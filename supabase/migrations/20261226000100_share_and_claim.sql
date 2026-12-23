create function public.finish_claim(p_user uuid, p_account bigint) returns text
language plpgsql volatile
set search_path = ''
as $$
declare
  target bigint := (select a.person_id from public.accounts a where a.id = p_account);
  mine bigint := (select p.id from public.people p where p.claimed_by = p_user);
begin
  if mine is null then
    update public.people set claimed_by = p_user, claimed_at = now()
    where id = target and claimed_by is null;
    if not found then
      raise exception 'Someone else claimed this profile first. Send a correction and an admin will sort it out.';
    end if;
    return 'claimed';
  end if;
  if mine = target then
    return 'claimed';
  end if;
  if (select claimed_by from public.people where id = target) is not null then
    raise exception 'That account belongs to someone else''s profile. Send a correction and an admin will sort it out.';
  end if;
  update public.accounts set person_id = mine where id = p_account;
  delete from public.people p
  where p.id = target and not exists (select 1 from public.accounts a where a.person_id = p.id);
  return 'merged';
end;
$$;
revoke all on function public.finish_claim(uuid, bigint) from public, anon, authenticated;

create or replace function public.verify_claim(p_attempt_id bigint) returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  att record;
  html text;
  found_code boolean;
begin
  if uid is null then
    raise exception 'Sign in first.';
  end if;
  select c.id, c.code, c.expires_at, c.verified_at, a.id as account_id, a.source_id as username,
         a.person_id
  into att
  from public.claim_attempts c join public.accounts a on a.id = c.account_id
  where c.id = p_attempt_id and c.user_id = uid;
  if att.id is null then
    raise exception 'That code isn''t yours. Start the claim again.';
  end if;
  if att.verified_at is not null then
    return 'claimed';
  end if;
  if att.expires_at <= now() then
    raise exception 'That code expired. Get a new one.';
  end if;
  if (select count(*) from public.bio_checks b
      where b.user_id = uid and b.checked_at > now() - interval '1 hour') >= 5 then
    raise exception 'You''ve checked 5 times this hour. Wait an hour, then press Verify again.';
  end if;

  html := public.devpost_user_html(att.username);
  found_code := html is not null and public.bio_has_code(html, att.code);
  insert into public.bio_checks (kind, user_id, account_id, found)
  values ('claim', uid, att.account_id, found_code);
  if html is null then
    return 'profile_missing';
  end if;
  if not found_code then
    return 'code_missing';
  end if;

  update public.claim_attempts set verified_at = now() where id = att.id;
  return public.finish_claim(uid, att.account_id);
end;
$$;

create function public.linked_github(p_html text) returns text
language sql immutable
set search_path = ''
as $$
  select lower((regexp_match(
    split_part(split_part(p_html, 'id="portfolio-user-links"', 2), '</ul>', 1),
    'ss-octocat"></span>\s*<a[^>]*\shref="https?://(?:www\.)?github\.com/([A-Za-z0-9-]{1,39})/?"', 'i'))[1])
$$;

create function public.my_github() returns text
language sql stable security definer
set search_path = ''
as $$
  select lower(i.identity_data ->> 'user_name')
  from auth.identities i
  where i.user_id = auth.uid() and i.provider = 'github'
    and i.last_sign_in_at > now() - interval '1 hour'
  order by i.last_sign_in_at desc
  limit 1
$$;

alter table public.bio_checks drop constraint bio_checks_kind_check;
alter table public.bio_checks add constraint bio_checks_kind_check check (kind in ('claim', 'removal', 'github'));

create function public.claim_with_github(p_username text) returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  github text := public.my_github();
  acc record;
  html text;
  linked text;
begin
  if uid is null then
    raise exception 'Sign in first.';
  end if;
  if github is null then
    raise exception 'Sign in with GitHub again, then try once more. GitHub sign-ins count for an hour.';
  end if;
  select * into acc from public.account_for(p_username);
  if acc.account_id is null then
    raise exception 'No Devpost account called "%" is on HackLadder yet. Check the spelling on your Devpost profile URL.', btrim(p_username);
  end if;
  if acc.claimed_by = uid then
    return 'claimed';
  end if;
  if acc.claimed_by is not null then
    raise exception 'Someone else has claimed that profile. Send a correction from the profile page and an admin will sort it out.';
  end if;
  if (select count(*) from public.bio_checks b
      where b.user_id = uid and b.checked_at > now() - interval '1 hour') >= 5 then
    raise exception 'You''ve checked 5 times this hour. Wait an hour, then try again.';
  end if;
  html := public.devpost_user_html(acc.username);
  linked := public.linked_github(html);
  insert into public.bio_checks (kind, user_id, account_id, found)
  values ('github', uid, acc.account_id, coalesce(linked = github, false));
  if html is null then
    return 'profile_missing';
  end if;
  if linked is null then
    return 'github_missing';
  end if;
  if linked <> github then
    return 'github_different';
  end if;
  return public.finish_claim(uid, acc.account_id);
end;
$$;
revoke all on function public.linked_github(text), public.my_github(), public.claim_with_github(text)
from public, anon, authenticated;
grant execute on function public.my_github(), public.claim_with_github(text) to authenticated;

create table public.email_settings (
  person_id     bigint primary key references public.people (id) on delete cascade,
  results       boolean not null default false,
  token         uuid not null default gen_random_uuid() unique,
  updated_at    timestamptz not null default now()
);
create table public.result_emails (
  person_id    bigint not null references public.people (id) on delete cascade,
  hackathon_id bigint not null references public.hackathons (id) on delete cascade,
  outcome      text not null check (outcome in ('before_opt_in', 'sent')),
  created_at   timestamptz not null default now(),
  primary key (person_id, hackathon_id)
);
alter table public.email_settings enable row level security;
alter table public.result_emails enable row level security;
revoke all on public.email_settings, public.result_emails from anon, authenticated;

create function public.my_result_emails() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select s.results from public.email_settings s
                   join public.people p on p.id = s.person_id
                   where p.claimed_by = auth.uid()), false)
$$;

create function public.set_result_emails(p_on boolean) returns boolean
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me bigint := (select p.id from public.people p where p.claimed_by = auth.uid());
begin
  if me is null then
    raise exception 'Claim your profile first.';
  end if;
  insert into public.email_settings (person_id, results) values (me, p_on)
  on conflict (person_id) do update set results = excluded.results, updated_at = now();
  if p_on then
    insert into public.result_emails (person_id, hackathon_id, outcome)
    select me, rh.hackathon_id, 'before_opt_in' from public.rating_history rh where rh.person_id = me
    on conflict do nothing;
  end if;
  return p_on;
end;
$$;

create function public.stop_emails(p_token uuid) returns boolean
language sql volatile security definer
set search_path = ''
as $$
  with stopped as (
    update public.email_settings set results = false, updated_at = now() where token = p_token returning 1
  )
  select exists (select 1 from stopped)
$$;
revoke all on function public.my_result_emails(), public.set_result_emails(boolean), public.stop_emails(uuid)
from public, anon, authenticated;
grant execute on function public.my_result_emails(), public.set_result_emails(boolean) to authenticated;
grant execute on function public.stop_emails(uuid) to anon, authenticated;

create function public.event_recap(p_slug text) returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with ev as (
    select h.id from public.public_hackathons h
    join public.hackathon_strength s on s.hackathon_id = h.id
    where h.slug = p_slug
  ),
  seats as (
    select distinct pr.id as project_id, a.person_id
    from ev
    join public.projects pr on pr.hackathon_id = ev.id
    join public.project_members m on m.project_id = pr.id
    join public.accounts a on a.id = m.account_id
  ),
  climbs as (
    select p.slug, p.display_name, rh.score_after - rh.score_before as gain, rh.score_after
    from ev
    join public.rating_history rh on rh.hackathon_id = ev.id
    join public.people p on p.id = rh.person_id and not p.hidden
    where rh.score_after > rh.score_before
      and exists (select 1 from seats s join public.prizes_won w on w.project_id = s.project_id and w.tier <= 4
                  where s.person_id = p.id)
    order by gain desc, rh.score_after desc, p.id
    limit 5
  ),
  lineups as (
    select s.project_id, array_agg(s.person_id) as members from seats s group by s.project_id
  ),
  regulars as (
    select c.members, c.events_together, c.placements_together
    from lineups l
    join public.crews c on c.members <@ l.members and c.members && l.members
    where c.placements_together > 0
    order by c.events_together desc, c.size desc
    limit 20
  )
  select jsonb_build_object(
    'slug', p_slug,
    'climbs', coalesce((select jsonb_agg(jsonb_build_object('slug', c.slug, 'name', c.display_name,
                                                            'gain', c.gain, 'score', c.score_after)
                                         order by c.gain desc, c.score_after desc) from climbs c), '[]'),
    'crews', coalesce((select jsonb_agg(jsonb_build_object('members', r.members, 'events', r.events_together,
                                                           'placements', r.placements_together)
                                        order by r.events_together desc)
                       from (select m.members, g.events_together, g.placements_together
                             from regulars g
                             cross join lateral public.crew_members(g.members) m
                             where m.visible = cardinality(g.members)
                             order by g.events_together desc limit 3) r), '[]'))
  from ev
$$;

create function public.find_hacker(p_name text) returns text
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select p.slug from public.account_for(p_name) a
     join public.people p on p.id = a.person_id where not p.hidden),
    (select p.slug from public.people p where p.slug = lower(btrim(p_name)) and not p.hidden))
$$;

create function public.head_to_head(p_a text, p_b text) returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with pair as (
    select p.id, p.slug, p.display_name, p.slug = p_a as is_a
    from public.people p
    where p.slug in (p_a, p_b) and not p.hidden and p_a <> p_b
  ),
  finishes as (
    select distinct on (pair.id, h.id)
           pair.is_a, h.id as hackathon_id, h.slug, h.title, h.ends_on, pr.id as project_id,
           pr.title as project, w.prize_name, w.tier
    from pair
    join public.accounts a on a.person_id = pair.id
    join public.project_members m on m.account_id = a.id
    join public.projects pr on pr.id = m.project_id
    join public.public_hackathons h on h.id = pr.hackathon_id
    left join lateral (
      select w.prize_name, w.tier from public.prizes_won w
      where w.project_id = pr.id and w.tier <= 4 order by w.tier, w.prize_name limit 1
    ) w on true
    order by pair.id, h.id, w.tier nulls last
  ),
  side as (
    select pair.is_a, jsonb_build_object(
      'slug', pair.slug, 'name', pair.display_name, 'rank', b.rank, 'score', r.score,
      'events', coalesce(r.events, 0), 'placements', coalesce(r.placements, 0),
      'grand_prizes', coalesce(r.grand_prizes, 0),
      'best_win', (select jsonb_build_object('slug', bw.event_slug, 'title', bw.event_title)
                   from public.best_win(pair.id) bw)) as card
    from pair
    left join public.ratings r on r.person_id = pair.id
    left join public.live_board b on b.person_id = pair.id
  )
  select jsonb_build_object(
    'slug', p_a,
    'a', (select s.card from side s where s.is_a),
    'b', (select s.card from side s where not s.is_a),
    'shared', coalesce((select jsonb_agg(jsonb_build_object(
                          'slug', x.slug, 'title', x.title, 'ends_on', x.ends_on,
                          'together', x.project_id = y.project_id,
                          'a_project', x.project, 'a_prize', x.prize_name, 'a_tier', x.tier,
                          'b_project', y.project, 'b_prize', y.prize_name, 'b_tier', y.tier)
                          order by x.ends_on desc nulls last)
                        from finishes x join finishes y on y.hackathon_id = x.hackathon_id and not y.is_a
                        where x.is_a), '[]'))
  where (select count(*) from pair) = 2
$$;
revoke all on function public.event_recap(text), public.find_hacker(text), public.head_to_head(text, text) from public;
grant execute on function public.event_recap(text), public.find_hacker(text), public.head_to_head(text, text)
to anon, authenticated;
