-- Invented data, rolled back. Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'owner@example.com'),
  ('00000000-0000-0000-0000-0000000000d2', 'visitor@example.com');
insert into public.admins (user_id) values ('00000000-0000-0000-0000-0000000000d1');
insert into public.hackathons (source, source_id, slug, title, url, ends_on) values
  ('test', 'mc1', 'mc-hard', 'MC Hard Hack', 'https://example.com/hard', current_date - 10),
  ('test', 'mc2', 'mc-won', 'MC Won Hack', 'https://example.com/won', current_date - 20);
insert into public.people (slug, display_name) values ('mc-ana', 'MC Ana'), ('mc-old', 'MC Old');
insert into public.accounts (source, source_id, display_name, person_id)
select 'devpost', 'mcuser-ana', display_name, id from public.people where slug = 'mc-ana';
insert into public.projects (source, source_id, hackathon_id, title)
select 'test', 'p-' || slug, id, title from public.hackathons where slug like 'mc-%';
insert into public.prizes_won (project_id, prize_name, tier)
select id, case source_id when 'p-mc-won' then 'Grand Prize' else 'Best Use of X' end,
       case source_id when 'p-mc-won' then 1 else 4 end
from public.projects where source_id like 'p-mc-%';
insert into public.project_members (project_id, account_id)
select p.id, a.id from public.projects p, public.accounts a
where p.source_id like 'p-mc-%' and a.source_id = 'mcuser-ana';
insert into public.hackathon_strength (hackathon_id, field_size, elite_count, win_odds, event_rating)
select id, 100, 5, case slug when 'mc-hard' then 200 else 20 end, case slug when 'mc-hard' then 1200 else 900 end
from public.hackathons where slug like 'mc-%';
insert into public.rating_history (person_id, hackathon_id, ends_on, score_before, score_after)
select p.id, h.id, h.ends_on, 1000, case h.slug when 'mc-won' then 1141 else 1009 end
from public.people p, public.hackathons h where p.slug = 'mc-ana' and h.slug like 'mc-%';
insert into public.ratings (person_id, mu, sigma, score, events, placements, grand_prizes, last_event_on,
                            percentile, provisional, rank)
select id, 25, 8, 1150, 2, 2, 1, current_date - 10, 1, true, case slug when 'mc-ana' then 1 end
from public.people where slug like 'mc-%';

set local role anon;
select is(public.hacker_page('mc-ana') -> 'best_win' ->> 'title', 'MC Won Hack',
          'the best win is the placement that raised the rating most');
select is(public.hacker_page('mc-ana') -> 'toughest_win' ->> 'title', 'MC Hard Hack',
          'the toughest win is still the hardest event');
select is((select best_event_title from public.ladder() where slug = 'mc-ana'), 'MC Won Hack',
          'the ladder shows the best win');
select is(public.provisional_count()::int, 1, 'the small-sample count covers only ranked hackers');

select lives_ok($$ select public.count_event('search') from generate_series(1, 2) $$, 'anyone can add to a daily total');
select throws_ok($$ select public.count_event('someone@example.com') $$, '23514', null, 'only known event names count');
select throws_ok($$ select * from public.site_counts $$, '42501', null, 'visitors cannot read the totals');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d2';
select is((select count(*)::int from public.site_counts), 0, 'signed-in non-admins see none');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select is((select total from public.site_counts where event = 'search'), 2, 'admins read one total per day and event');

select * from finish();
rollback;
