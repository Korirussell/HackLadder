-- /upcoming filters by country and format (§15 2026-12-16): upcoming_events also returns the
-- MLH event's country. The return type changes, so the function is dropped and recreated with
-- the same body, privacy filters and grants.
drop function public.upcoming_events(integer);

create function public.upcoming_events(p_limit integer default 60)
returns table (name text, starts_at timestamptz, ends_at timestamptz, format text, location text,
               website_url text, country text)
language sql stable security definer
set search_path = ''
as $$
  select e.name, e.starts_at, e.ends_at, e.format, e.location, e.website_url, e.country
  from public.mlh_events e
  where e.ends_at > now()
    and not e.is_high_school
    and e.name !~* '(high school|middle school|secondary|\mhs\M|for teens)'
  order by e.starts_at
  limit least(greatest(coalesce(p_limit, 60), 1), 200)
$$;

revoke execute on function public.upcoming_events(integer) from public, anon, authenticated;
grant execute on function public.upcoming_events(integer) to anon, authenticated;
