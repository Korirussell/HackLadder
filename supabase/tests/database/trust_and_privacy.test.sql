-- Invented data, rolled back. Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'admin@example.com'),
  ('00000000-0000-0000-0000-0000000000f2', 'owner@example.com');
insert into public.admins (user_id) values ('00000000-0000-0000-0000-0000000000f1');
insert into public.people (slug, display_name) select 'tp-' || n, 'TP ' || n from unnest(array['a','b','c','d','owned','x1','x2','y1','y2','z1','z2','mate']) n;
update public.people set claimed_by = '00000000-0000-0000-0000-0000000000f2', claimed_at = now() where slug = 'tp-owned';
insert into public.accounts (source, source_id, display_name, person_id)
select 'devpost', replace(slug, 'tp-', 'tpuser-'),
       case when slug in ('tp-x1', 'tp-x2') then 'Xena Testcase' when slug in ('tp-y1', 'tp-y2') then 'Yara Testcase'
            when slug in ('tp-z1', 'tp-z2') then 'Zed Testcase' else display_name end, id
from public.people where slug like 'tp-%';

set local role anon;
select is(public.request_removal('TPUSER-a', repeat('a', 32)), 'hidden', 'a request hides the profile at once');
select is(public.request_removal('tpuser-a', repeat('b', 32)), 'hidden', 'asking twice is fine');
select is((select count(*)::int from public.public_people where slug = 'tp-a'), 0, 'and it is gone from public pages');
select throws_like($$ select public.request_removal('tpuser-owned', repeat('a', 32)) $$, 'That profile is claimed%', 'nobody can hide a claimed profile');
select lives_ok($$ select public.request_removal('tpuser-b', repeat('a', 32)) $$, 'a second in a day is allowed');
select throws_like($$ select public.request_removal('tpuser-c', repeat('a', 32)) $$, 'You''ve hidden two%', 'a third is not');
select throws_ok($$ select * from public.removal_requests $$, '42501', null, 'the public cannot list requests');
reset role;

update public.removal_requests set requested_at = now() - interval '13 days';
select is(public.restore_unconfirmed_removals(), 0, 'nothing comes back before 14 days');
insert into public.removals (person_id, reason) select id, 'self-removal (bio code)' from public.people where slug = 'tp-b';
select is((select status from public.removal_requests r join public.people p on p.id = r.person_id where p.slug = 'tp-b'), 'verified', 'a bio code confirms the request');
update public.removal_requests set requested_at = now() - interval '15 days';
select is(public.restore_unconfirmed_removals(), 1, 'an unconfirmed one comes back after 14 days');
select is((select array_agg(hidden order by slug) from public.people where slug in ('tp-a', 'tp-b')), array[false, true], 'the confirmed one stays hidden');
set local role anon;
select throws_like($$ select public.request_removal('tpuser-a', repeat('c', 32)) $$, 'That profile was hidden before%', 'an unconfirmed profile cannot be hidden again and again');
select lives_ok($$ select public.request_removal('tpuser-c', repeat('c', 32)) $$, 'other requests still work');
select throws_ok($$ select public.confirm_removal(1) $$, '42501', null, 'the public cannot confirm');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f2';
select throws_ok($$ select public.confirm_removal(1) $$, '42501', null, 'nor can other users');
select is((select count(*)::int from public.waiting_removals()), 0, 'other users see no queue');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
select is((select usernames from public.waiting_removals()), array['tpuser-c'], 'admins see who is waiting');
select lives_ok($$ select public.confirm_removal((select person_id from public.waiting_removals())) $$, 'and can confirm');
select is((select count(*)::int from public.waiting_removals()), 0, 'which empties the queue');
reset role;

insert into public.hackathons (source, source_id, slug, title, url, ends_on) values
  ('test', 'tp1', 'tp-one', 'TP One', 'https://example.com/1', current_date - 50),
  ('test', 'tp2', 'tp-two', 'TP Two', 'https://example.com/2', current_date - 20);
insert into public.projects (source, source_id, hackathon_id, title)
select 'test', v.p, h.id, v.p from (values ('tp-p1', 'tp-one'), ('tp-p2', 'tp-two'), ('tp-p3', 'tp-two'), ('tp-p4', 'tp-one')) v (p, e)
join public.hackathons h on h.slug = v.e;
insert into public.project_members (project_id, account_id)
select p.id, a.id from (values
  ('tp-p1', 'tpuser-x1'), ('tp-p1', 'tpuser-mate'), ('tp-p2', 'tpuser-x2'), ('tp-p2', 'tpuser-mate'),
  ('tp-p1', 'tpuser-y1'), ('tp-p4', 'tpuser-y2'), ('tp-p2', 'tpuser-y1'), ('tp-p2', 'tpuser-y2'),
  ('tp-p1', 'tpuser-z1'), ('tp-p3', 'tpuser-z2')) v (p, a)
join public.projects p on p.source_id = v.p join public.accounts a on a.source_id = v.a;
select lives_ok($$ select public.find_duplicates() $$, 'looks for duplicates');
select is((select count(*)::int from public.merge_candidates mc join public.accounts a on a.id = mc.account_a where a.source_id like 'tpuser-x%'), 1, 'same name and a shared teammate is a candidate');
select is((select count(*)::int from public.merge_candidates mc join public.accounts a on a.id = mc.account_a where a.source_id like 'tpuser-y%'), 0, 'rivals at one event are two people');
select is((select count(*)::int from public.merge_candidates mc join public.accounts a on a.id = mc.account_a where a.source_id like 'tpuser-z%'), 0, 'a name alone is never enough');

set local role authenticated;
select is((select username_b from public.duplicate_queue() where username_a = 'tpuser-x1'), 'tpuser-x2', 'admins see the pair');
select is((select public.review_duplicate(account_a, account_b, true) from public.duplicate_queue() where username_a = 'tpuser-x1'), 'merged', 'and can merge it');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f2';
select throws_ok($$ select public.review_duplicate(1, 2, true) $$, '42501', null, 'nobody else can');
reset role;
select is((select count(distinct person_id)::int from public.accounts where source_id in ('tpuser-x1', 'tpuser-x2')), 1, 'both accounts are now one person');

insert into public.corrections (person_id, submitted_by, kind)
select id, '00000000-0000-0000-0000-0000000000f2', 'remove_project' from public.people where slug = 'tp-mate';
set local role authenticated;
select throws_ok($$ select public.approve_result_correction(1, 'x', 'y', null) $$, '42501', null, 'only admins approve corrections');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
select throws_like($$ select public.approve_result_correction((select max(id) from public.corrections), 'tp-p3', 'tp-two', null) $$, 'That person isn''t on%', 'a wrong project is refused');
select lives_ok($$ select public.approve_result_correction((select max(id) from public.corrections), 'tp-p1', 'tp-one', null, 'Thanks') $$, 'the right one is approved');
select is((select project_id is not null and status = 'approved' from public.corrections order by id desc limit 1), true, 'with the project the rating run will fix');

select * from finish();
rollback;
