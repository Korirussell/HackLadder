create function public.toughest_win(p_person bigint)
returns table (event_slug text, event_title text, prize_name text, win_odds real)
language sql stable security definer
set search_path = ''
as $$
  select h.slug, h.title, w.prize_name, hs.win_odds
  from public.accounts a
  join public.project_members m on m.account_id = a.id
  join public.projects pr on pr.id = m.project_id
  join public.public_hackathons h on h.id = pr.hackathon_id
  join public.prizes_won w on w.project_id = pr.id and w.tier <= 4
  left join public.hackathon_strength hs on hs.hackathon_id = h.id
  where a.person_id = p_person
  order by hs.event_rating desc nulls last, w.tier, h.ends_on desc nulls last
  limit 1
$$;

create or replace function public.best_win(p_person bigint)
returns table (event_slug text, event_title text, prize_name text, win_odds real)
language sql stable security definer
set search_path = ''
as $$
  select h.slug, h.title, w.prize_name, hs.win_odds
  from public.accounts a
  join public.project_members m on m.account_id = a.id
  join public.projects pr on pr.id = m.project_id
  join public.public_hackathons h on h.id = pr.hackathon_id
  join public.prizes_won w on w.project_id = pr.id and w.tier <= 4
  left join public.hackathon_strength hs on hs.hackathon_id = h.id
  left join public.rating_history rh on rh.person_id = p_person and rh.hackathon_id = h.id
  where a.person_id = p_person
  order by rh.score_after - rh.score_before desc nulls last, w.tier, hs.event_rating desc nulls last,
           h.ends_on desc nulls last
  limit 1
$$;

revoke all on function public.toughest_win(bigint), public.best_win(bigint) from public, anon, authenticated;

create or replace function public.hacker_page(p_slug text) returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with person as (
    select p.* from public.people p where p.slug = p_slug and not p.hidden
  ),
  entries as (
    select distinct on (h.id)
           h.id as hackathon_id, h.slug, h.title, h.ends_on, pr.id as project_id, pr.title as project,
           pr.source_id, w.prize_name, w.tier
    from person
    join public.accounts a on a.person_id = person.id
    join public.project_members m on m.account_id = a.id
    join public.projects pr on pr.id = m.project_id
    join public.public_hackathons h on h.id = pr.hackathon_id
    left join lateral (
      select w.prize_name, w.tier from public.prizes_won w
      where w.project_id = pr.id order by w.tier, w.prize_name limit 1
    ) w on true
    order by h.id, w.tier nulls last
  ),
  trophies as (
    select distinct pr.id as project_id, pr.title as project, pr.source_id, h.slug, h.title, h.ends_on,
           w.prize_name, w.tier
    from person
    join public.accounts a on a.person_id = person.id
    join public.project_members m on m.account_id = a.id
    join public.projects pr on pr.id = m.project_id
    join public.public_hackathons h on h.id = pr.hackathon_id
    join public.prizes_won w on w.project_id = pr.id
    where w.tier < 5
  ),
  mates as (
    select o.id as person_id, o.slug as person_slug,
           coalesce(o.display_name, oa.display_name) as display_name,
           count(distinct pr.hackathon_id) as events
    from person
    join public.accounts a on a.person_id = person.id
    join public.project_members m on m.account_id = a.id
    join public.projects pr on pr.id = m.project_id
    join public.public_hackathons h on h.id = pr.hackathon_id
    join public.project_members om on om.project_id = pr.id
    join public.accounts oa on oa.id = om.account_id
    join public.people o on o.id = oa.person_id
    where o.id <> person.id and not o.hidden
    group by o.id, o.slug, coalesce(o.display_name, oa.display_name)
    order by events desc, display_name
    limit 6
  ),
  standing as (
    select b.rank, b.percentile, (select max(r.rank) from public.ratings r)::bigint as size
    from public.live_board b
    where b.person_id = (select id from person)
  )
  select jsonb_build_object(
    'slug', p.slug,
    'display_name', p.display_name,
    'is_claimed', p.claimed_by is not null,
    'profile_theme', case when p.claimed_by is not null then p.profile_theme end,
    'avatar_path', case when p.claimed_by is not null then p.avatar_path end,
    'layout', case when p.claimed_by is not null then p.profile_layout else '{}'::jsonb end,
    'bio', case when p.claimed_by is not null then p.bio end,
    'links', jsonb_strip_nulls(jsonb_build_object(
      'linkedin', case when p.claimed_by is not null then p.linkedin_url end,
      'github', case when p.claimed_by is not null then p.github_url end,
      'website', case when p.claimed_by is not null then p.website_url end)),
    'school', (select jsonb_build_object('slug', s.slug, 'name', s.name)
               from public.schools s where s.id = p.school_id),
    'usernames', coalesce((select jsonb_agg(a.source_id order by a.source_id)
                           from public.accounts a where a.person_id = p.id and a.source = 'devpost'),
                          '[]'),
    'rating', (select jsonb_build_object(
                 'score', r.score, 'events', r.events, 'placements', r.placements,
                 'grand_prizes', r.grand_prizes, 'percentile', r.percentile,
                 'provisional', r.provisional, 'last_event_on', r.last_event_on,
                 'mu', r.mu, 'sigma', r.sigma)
               from public.ratings r where r.person_id = p.id),
    'rank', (select s.rank from standing s),
    'board_size', (select max(r.rank) from public.ratings r),
    'tier', (select public.rank_tier(s.rank, s.percentile) from standing s),
    'month_change', public.month_change(p.id),
    'history', coalesce((select jsonb_agg(jsonb_build_object(
                           'ends_on', rh.ends_on, 'score', rh.score_after, 'event', h.title)
                           order by rh.ends_on, rh.hackathon_id)
                         from public.rating_history rh
                         join public.public_hackathons h on h.id = rh.hackathon_id
                         where rh.person_id = p.id), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object(
                          'slug', e.slug, 'title', e.title, 'ends_on', e.ends_on,
                          'project_id', e.project_id, 'project', e.project, 'project_slug', e.source_id,
                          'prize', e.prize_name, 'tier', e.tier,
                          'change', rh.score_after - rh.score_before)
                          order by e.ends_on desc nulls last, e.title)
                        from entries e
                        left join public.rating_history rh
                          on rh.person_id = p.id and rh.hackathon_id = e.hackathon_id), '[]'),
    'trophies', coalesce((select jsonb_agg(jsonb_build_object(
                            'key', t.project_id || ':' || t.prize_name,
                            'prize', t.prize_name, 'tier', t.tier,
                            'project_id', t.project_id, 'project', t.project, 'project_slug', t.source_id,
                            'event_slug', t.slug, 'event', t.title, 'ends_on', t.ends_on)
                            order by t.tier, t.ends_on desc nulls last, t.prize_name)
                          from trophies t), '[]'),
    'teammates', coalesce((select jsonb_agg(jsonb_build_object(
                             'slug', m.person_slug, 'name', m.display_name, 'events', m.events)
                             order by m.events desc, m.display_name)
                           from mates m), '[]'),
    'best_crew', (select jsonb_build_object('members', m.members, 'events', c.events_together, 'score', c.score)
                  from public.crews c
                  cross join lateral public.crew_members(c.members) m
                  where c.members @> array[p.id] and m.visible = c.size
                  order by c.score desc nulls last, c.size desc limit 1),
    'toughest_win', (select jsonb_build_object('slug', bw.event_slug, 'title', bw.event_title,
                                               'prize', bw.prize_name, 'win_odds', bw.win_odds)
                     from public.toughest_win(p.id) bw),
    'best_win', (select jsonb_build_object('slug', bw.event_slug, 'title', bw.event_title,
                                           'prize', bw.prize_name, 'win_odds', bw.win_odds)
                 from public.best_win(p.id) bw),
    'active_since', (select min(e.ends_on) from entries e)
  )
  from person p
$$;

create or replace function public.provisional_count() returns bigint
language sql stable security definer
set search_path = ''
as $$
  select count(*) from public.live_board b
  join public.ratings r on r.person_id = b.person_id
  where r.provisional
$$;

create table public.site_counts (
  day   date not null default (now() at time zone 'utc')::date,
  event text not null check (event in ('search', 'profile_view', 'claim_started', 'claim_verified',
                                       'share', 'add_submitted')),
  total integer not null default 1,
  primary key (day, event)
);
alter table public.site_counts enable row level security;
revoke all on public.site_counts from anon, authenticated;
grant select on public.site_counts to authenticated;
create policy "admins read site counts" on public.site_counts
  for select to authenticated using (public.is_admin());

create function public.count_event(p_event text) returns void
language sql volatile security definer
set search_path = ''
as $$
  insert into public.site_counts (event) values (p_event)
  on conflict (day, event) do update set total = public.site_counts.total + 1
$$;
revoke all on function public.count_event(text) from public;
grant execute on function public.count_event(text) to anon, authenticated;

alter table public.add_requests add column visitor text check (visitor ~ '^[0-9a-f]{32}$');

drop function public.request_add(text);
create function public.request_add(p_username text, p_visitor text default null)
returns table (username text, status text, is_new boolean)
language plpgsql volatile security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  u text := btrim(p_username);
  r public.add_requests;
begin
  if u is null or u !~ '^[A-Za-z0-9_-]{1,40}$' then
    raise exception 'add_requests_bad_username' using errcode = '22023';
  end if;
  update public.add_requests a set visitor = null
  where a.visitor is not null and a.created_at <= now() - interval '24 hours';
  select * into r from public.add_requests a
  where lower(a.username) = lower(u) and a.created_at > now() - interval '24 hours' and a.status <> 'failed'
  order by a.created_at desc, a.id desc limit 1;
  if found then
    return query select r.username, r.status, false;
    return;
  end if;
  if (select count(*) from public.add_requests a
      where a.visitor is not distinct from p_visitor and a.created_at > now() - interval '24 hours')
     >= (case when p_visitor is null then 50 else 3 end) then
    raise exception 'add_requests_visitor_limit' using errcode = '54000';
  end if;
  if (select count(*) from public.add_requests a where a.created_at > now() - interval '24 hours') >= 200 then
    raise exception 'add_requests_busy' using errcode = '54000';
  end if;
  insert into public.add_requests (username, visitor) values (u, p_visitor) returning * into r;
  return query select r.username, r.status, true;
end
$$;
revoke all on function public.request_add(text, text) from public;
grant execute on function public.request_add(text, text) to anon, authenticated;
