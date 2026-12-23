create index search_index_prefix on public.search_index (key text_pattern_ops);

create or replace function public.search(q text, lim integer default 8)
returns table (kind text, slug text, name text, username text, school text, rank_score real)
language plpgsql stable security definer
set search_path = ''
set plan_cache_mode = force_custom_plan
as $$
#variable_conflict use_column
declare
  needle text := lower(public.f_unaccent(btrim(q)));
  prefix text := replace(replace(replace(needle, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  wanted integer := least(greatest(coalesce(lim, 8), 1), 50);
begin
  if needle is null or length(needle) < 2 then
    return;
  end if;
  if length(needle) <= 3 then
    return query
      with matches as (
        select si.*, 0 as match_rank from public.search_index si where si.usernames @> array[needle]
        union all
        select si.*, 1 from public.search_index si where si.key like prefix and not si.usernames @> array[needle]
      )
      select m.kind, m.slug, m.name, m.username, m.school, m.rank_score
      from matches m
      where not (m.kind = 'hacker' and exists (select 1 from public.people p where p.id = m.ref_id and p.hidden))
      order by m.match_rank, m.rank_score desc nulls last, m.name
      limit wanted;
    return;
  end if;
  return query
    with matches as (
      select si.*,
             case when si.usernames @> array[needle] then 0 when starts_with(si.key, needle) then 1 else 2 end as match_rank,
             greatest(extensions.word_similarity(needle, si.key), extensions.similarity(needle, si.key)) as sim
      from public.search_index si
      where si.usernames @> array[needle]
         or needle operator(extensions.<%) si.key
         or si.key operator(extensions.%) needle
         or si.key like prefix
    )
    select m.kind, m.slug, m.name, m.username, m.school, m.rank_score
    from matches m
    where not (m.kind = 'hacker' and exists (select 1 from public.people p where p.id = m.ref_id and p.hidden))
    order by m.match_rank, m.sim desc, m.rank_score desc nulls last
    limit wanted;
end;
$$;
