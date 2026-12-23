create function public.ladder_position(p_name text) returns bigint
language sql stable security definer
set search_path = ''
as $$
  select b.rank from public.live_board b
  join public.people p on p.id = b.person_id
  where p.slug = public.find_hacker(p_name)
$$;
revoke all on function public.ladder_position(text) from public;
grant execute on function public.ladder_position(text) to anon, authenticated;
