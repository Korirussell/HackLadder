begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into public.people (slug, display_name, hidden) values
  ('t-ana', 'Zqa Testone', false), ('t-ben', 'Zqa Testtwo', false), ('t-cy', 'Zqb Testthree', false), ('t-hid', 'Zqa Testhidden', true);
insert into public.accounts (source_id, display_name, person_id)
select 'zq' || right(slug, 2) || 'user', display_name, id from public.people where slug like 't-%';
insert into public.ratings (person_id, mu, sigma, score, events, placements, grand_prizes, last_event_on, percentile, provisional, rank)
select id, 30, 2, 2000 - 100 * n, case slug when 't-cy' then 1 else 4 end, 1, 0, current_date - 10, 50, slug = 't-cy',
       case slug when 't-hid' then null else n end
from (select *, row_number() over (order by hidden, slug) as n from public.people where slug like 't-%') p;
insert into public.hackathons (source_id, slug, title, url, ends_on)
values ('t-old', 't-old', 'Test Old', 'https://t-old.example.com/', '2024-05-01'), ('t-new', 't-new', 'Test New', 'https://t-new.example.com/', '2026-05-01');
insert into public.rating_history (person_id, hackathon_id, ends_on, score_before, score_after)
select p.id, h.id, h.ends_on, 1000, 1100 from public.people p
join public.hackathons h on (p.slug = 't-ana' and h.slug = 't-old') or (p.slug = 't-ben' and h.slug = 't-new');
refresh materialized view public.search_index;

set local role anon;
select is(public.ladder_position('t-ben'), 2::bigint, 'a profile address finds its position');
select is(public.ladder_position('zqenuser'), 2::bigint, 'so does a Devpost username');
select is(public.ladder_position('t-hid'), null, 'a hidden hacker has no position');
select is(public.ladder_position('nobody-at-all'), null, 'an unknown name has no position');
select is((select count(*)::int from public.ladder(p_established => true) where slug like 't-%'), 2, 'established leaves out hackers under 3 events');
select is((select string_agg(slug, ',') from public.ladder(p_active_year => 2024) where slug like 't-%'), 't-ana', 'active year keeps only people with an event that year');
select is((select count(*)::int from public.ladder() where slug like 't-%'), 3, 'no filter shows everyone on the board');

select is((select array_agg(slug) from public.search('zqa', 8)), array['t-ana', 't-ben'], 'three letters match name prefixes, best rated first');
select is((select array_agg(slug) from public.search('ZQÁ', 8)), array['t-ana', 't-ben'], 'case and accents do not matter');
select is((select count(*)::int from public.search('z%', 8)), 0, 'a percent sign is a plain character');
select is((select count(*)::int from public.search('z', 8)), 0, 'one letter is too short');
select is((select slug from public.search('zqenuser', 1)), 't-ben', 'an exact username comes first');
select is((select slug from public.search('zqb testhree', 1)), 't-cy', 'longer searches forgive a typo');
select is((select count(*)::int from public.search('testhidden', 8) where slug = 't-hid'), 0, 'hidden people never appear');
reset role;

select * from finish();
rollback;
