create table public.removal_requests (
  person_id    bigint primary key references public.people (id) on delete cascade,
  requested_at timestamptz not null default now(),
  visitor      text check (visitor ~ '^[0-9a-f]{32}$'),
  status       text not null default 'waiting' check (status in ('waiting', 'verified', 'restored'))
);
create index removal_requests_requested_idx on public.removal_requests (requested_at);
alter table public.removal_requests enable row level security;
revoke all on public.removal_requests from anon, authenticated;
grant select (person_id, requested_at, status) on public.removal_requests to authenticated;
create policy "admins read removal requests" on public.removal_requests
  for select to authenticated using ((select public.is_admin()));

create function public.request_removal(p_username text, p_visitor text default null) returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  acc record;
  before public.removal_requests;
begin
  select * into acc from public.account_for(p_username);
  if acc.account_id is null then
    raise exception 'No Devpost account called "%" is on HackLadder, so there''s nothing to remove.', btrim(p_username);
  end if;
  if acc.claimed_by is not null then
    raise exception 'That profile is claimed, so only its owner can hide it. Sign in and use your profile page, or verify with a code.';
  end if;
  update public.removal_requests set visitor = null
  where visitor is not null and requested_at <= now() - interval '24 hours';
  if (select p.hidden from public.people p where p.id = acc.person_id) then
    return 'hidden';
  end if;
  select * into before from public.removal_requests r where r.person_id = acc.person_id;
  if before.status = 'restored' and before.requested_at > now() - interval '90 days' then
    raise exception 'That profile was hidden before and nobody confirmed it. Verify with a code to remove it for good.';
  end if;
  if (select count(*) from public.removal_requests r
      where r.visitor is not distinct from p_visitor and r.requested_at > now() - interval '24 hours')
     >= (case when p_visitor is null then 10 else 2 end) then
    raise exception 'You''ve hidden two profiles today. Verify with a code instead.';
  end if;
  if (select count(*) from public.removal_requests r where r.requested_at > now() - interval '24 hours') >= 50 then
    raise exception 'Lots of requests today. Verify with a code instead.';
  end if;
  insert into public.removal_requests (person_id, visitor) values (acc.person_id, p_visitor)
  on conflict (person_id) do update
    set requested_at = now(), visitor = excluded.visitor, status = 'waiting';
  update public.people set hidden = true where id = acc.person_id;
  return 'hidden';
end;
$$;

create function public.confirm_removal_request() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.removal_requests set status = 'verified' where person_id = new.person_id;
  return new;
end;
$$;
create trigger confirm_removal_request after insert on public.removals
  for each row execute function public.confirm_removal_request();

create function public.confirm_removal(p_person bigint) returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can confirm removals.' using errcode = '42501';
  end if;
  insert into public.removals (person_id, reason) values (p_person, 'confirmed by an admin')
  on conflict (person_id) do nothing;
  update public.people set hidden = true where id = p_person;
end;
$$;

create function public.waiting_removals()
returns table (person_id bigint, display_name text, usernames text[], requested_at timestamptz, restores_on date)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.display_name, array_agg(a.source_id), r.requested_at, (r.requested_at + interval '14 days')::date
  from public.removal_requests r
  join public.people p on p.id = r.person_id
  join public.accounts a on a.person_id = p.id
  where r.status = 'waiting' and public.is_admin()
  group by p.id, p.display_name, r.requested_at
  order by r.requested_at
$$;

create function public.restore_unconfirmed_removals() returns integer
language plpgsql volatile
set search_path = ''
as $$
declare
  n integer;
begin
  with expired as (
    update public.removal_requests r set status = 'restored'
    where r.status = 'waiting' and r.requested_at < now() - interval '14 days'
      and not exists (select 1 from public.removals v where v.person_id = r.person_id)
    returning r.person_id
  )
  update public.people p set hidden = false from expired e where p.id = e.person_id and p.claimed_by is null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.request_removal(text, text), public.confirm_removal_request(),
  public.confirm_removal(bigint), public.waiting_removals(), public.restore_unconfirmed_removals()
from public, anon, authenticated;
grant execute on function public.request_removal(text, text) to anon, authenticated;
grant execute on function public.confirm_removal(bigint), public.waiting_removals() to authenticated;

create or replace function public.sitemap_entries()
returns table (kind text, slug text, updated_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select 'hacker', p.slug, p.updated_at from public.people p
  where not p.hidden and exists (select 1 from public.ratings r where r.person_id = p.id and r.placements > 0)
  union all
  select 'school', s.slug, s.updated_at from public.schools s
  where exists (select 1 from public.people p where p.school_id = s.id and not p.hidden)
  union all
  select 'event', h.slug, null from public.public_hackathons h
  where exists (select 1 from public.hackathon_strength s where s.hackathon_id = h.id)
  union all
  select 'series', es.slug, es.updated_at from public.event_series es
  where exists (select 1 from public.series_strength s where s.series_id = es.id)
$$;

alter table public.merge_candidates
  add column status text not null default 'open' check (status in ('open', 'merged', 'different'));

create function public.find_duplicates() returns integer
language plpgsql volatile
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.merge_candidates where status = 'open';
  with names as (
    select a.id, a.person_id, regexp_replace(lower(public.f_unaccent(a.display_name)), '[^a-z ]', '', 'g') as name
    from public.accounts a
  ),
  shared_names as (
    select name from names where name ~ '^[a-z]{2,}( [a-z]+)+$'
    group by name having count(*) between 2 and 40
  ),
  pairs as materialized (
    select x.id as a, y.id as b
    from names x join names y using (name) join shared_names using (name)
    where y.id > x.id and y.person_id <> x.person_id
  ),
  involved as materialized (select a as id from pairs union select b from pairs),
  teammates as materialized (
    select distinct i.id, om.account_id as mate
    from involved i
    join public.project_members m on m.account_id = i.id
    join public.project_members om on om.project_id = m.project_id and om.account_id <> i.id
  ),
  entries as materialized (
    select i.id, pr.hackathon_id, pr.id as project_id
    from involved i
    join public.project_members m on m.account_id = i.id
    join public.projects pr on pr.id = m.project_id
  ),
  met as (
    select p.a, p.b, bool_or(x.project_id = y.project_id) as same_project,
           bool_or(x.project_id <> y.project_id) as rival_projects
    from pairs p
    join entries x on x.id = p.a
    join entries y on y.id = p.b and y.hackathon_id = x.hackathon_id
    group by p.a, p.b
  ),
  mutual as (
    select p.a, p.b, count(*)::int as teammates
    from pairs p
    join teammates x on x.id = p.a
    join teammates y on y.id = p.b and y.mate = x.mate
    group by p.a, p.b
  )
  insert into public.merge_candidates (account_a, account_b, score, reasons)
  select p.a, p.b,
         least(0.99, 0.5 + 0.1 * least(coalesce(mu.teammates, 0), 4)
                     + case when coalesce(me.same_project, false) then 0.15 else 0 end),
         jsonb_build_object('same_name', true, 'shared_teammates', coalesce(mu.teammates, 0),
                            'same_project', coalesce(me.same_project, false))
  from pairs p
  left join mutual mu on mu.a = p.a and mu.b = p.b
  left join met me on me.a = p.a and me.b = p.b
  where (mu.teammates > 0 or me.same_project) and not coalesce(me.rival_projects, false)
  on conflict (account_a, account_b) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.my_merge_candidates()
returns table (username text, display_name text, score real)
language sql stable security definer
set search_path = ''
as $$
  select o.source_id, o.display_name, mc.score
  from public.people me
  join public.accounts mine on mine.person_id = me.id
  join public.merge_candidates mc on mine.id in (mc.account_a, mc.account_b) and mc.status = 'open'
  join public.accounts o on o.id = case when mc.account_a = mine.id then mc.account_b else mc.account_a end
  join public.people op on op.id = o.person_id and not op.hidden
  where me.claimed_by = auth.uid() and o.person_id is distinct from me.id
  order by mc.score desc
$$;

create function public.duplicate_queue(p_limit integer default 50)
returns table (account_a bigint, account_b bigint, name text, username_a text, username_b text,
               slug_a text, slug_b text, events_a integer, events_b integer, score real, reasons jsonb,
               waiting bigint)
language sql stable security definer
set search_path = ''
as $$
  select mc.account_a, mc.account_b, a.display_name, a.source_id, b.source_id, pa.slug, pb.slug,
         coalesce(ra.events, 0), coalesce(rb.events, 0), mc.score, mc.reasons, count(*) over ()
  from public.merge_candidates mc
  join public.accounts a on a.id = mc.account_a
  join public.accounts b on b.id = mc.account_b
  join public.people pa on pa.id = a.person_id and not pa.hidden
  join public.people pb on pb.id = b.person_id and not pb.hidden
  left join public.ratings ra on ra.person_id = pa.id
  left join public.ratings rb on rb.person_id = pb.id
  where mc.status = 'open' and pa.id <> pb.id and public.is_admin()
  order by mc.score desc, coalesce(ra.placements, 0) + coalesce(rb.placements, 0) desc, mc.account_a
  limit least(greatest(p_limit, 1), 200)
$$;

create function public.review_duplicate(p_a bigint, p_b bigint, p_same boolean) returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  keep record;
  gone record;
begin
  if not public.is_admin() then
    raise exception 'Only admins can review duplicates.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.merge_candidates where account_a = p_a and account_b = p_b) then
    raise exception 'That pair isn''t in the list.';
  end if;
  if not p_same then
    update public.merge_candidates set status = 'different' where account_a = p_a and account_b = p_b;
    return 'different';
  end if;
  select p.* into keep from public.accounts a join public.people p on p.id = a.person_id
  where a.id in (p_a, p_b) order by p.claimed_by is null, p.id limit 1;
  select p.* into gone from public.accounts a join public.people p on p.id = a.person_id
  where a.id in (p_a, p_b) and p.id <> keep.id limit 1;
  if gone.id is not null then
    if gone.claimed_by is not null then
      raise exception 'Both profiles are claimed. Their owner has to merge them.';
    end if;
    if gone.hidden or keep.hidden then
      raise exception 'One of these profiles is hidden, so it stays as it is.';
    end if;
    update public.accounts set person_id = keep.id where person_id = gone.id;
    delete from public.people where id = gone.id;
  end if;
  update public.merge_candidates set status = 'merged' where account_a = p_a and account_b = p_b;
  return 'merged';
end;
$$;
revoke all on function public.find_duplicates(), public.duplicate_queue(integer),
  public.review_duplicate(bigint, bigint, boolean) from public, anon, authenticated;
grant execute on function public.duplicate_queue(integer), public.review_duplicate(bigint, bigint, boolean)
to authenticated;

alter table public.corrections
  add column project_id bigint references public.projects (id) on delete set null,
  add column prizes text[];

create function public.approve_result_correction(p_id bigint, p_project text, p_event text, p_prizes text[],
                                                 p_note text default null)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  c public.corrections;
  project bigint;
begin
  if not public.is_admin() then
    raise exception 'Only admins can approve corrections.' using errcode = '42501';
  end if;
  select * into c from public.corrections where id = p_id;
  if c.id is null or c.kind not in ('remove_project', 'add_to_project', 'fix_placement') then
    raise exception 'That correction isn''t about a project.';
  end if;
  begin
    select pr.id into strict project
    from public.projects pr join public.hackathons h on h.id = pr.hackathon_id
    where pr.source_id = p_project and h.slug = p_event;
  exception when no_data_found then
    raise exception 'No project "%" at event "%".', p_project, p_event;
  end;
  if c.kind <> 'add_to_project' and not exists (
    select 1 from public.project_members m join public.accounts a on a.id = m.account_id
    where m.project_id = project and a.person_id = c.person_id) then
    raise exception 'That person isn''t on that project.';
  end if;
  update public.corrections
  set status = 'approved', reviewer = auth.uid(), reviewed_at = now(), note = coalesce(p_note, note),
      project_id = project, prizes = case when c.kind = 'fix_placement' then coalesce(p_prizes, '{}') end
  where id = p_id;
end;
$$;
revoke all on function public.approve_result_correction(bigint, text, text, text[], text) from public, anon, authenticated;
grant execute on function public.approve_result_correction(bigint, text, text, text[], text) to authenticated;
