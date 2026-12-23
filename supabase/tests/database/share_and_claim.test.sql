-- Invented data, rolled back. Devpost is never contacted. Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'gh@example.com'),
  ('00000000-0000-0000-0000-0000000000e2', 'stale@example.com'),
  ('00000000-0000-0000-0000-0000000000e3', 'email-only@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at) values
  ('9001', '00000000-0000-0000-0000-0000000000e1', '{"user_name": "Ana-Codes"}', 'github', now()),
  ('9002', '00000000-0000-0000-0000-0000000000e2', '{"user_name": "bo-codes"}', 'github', now() - interval '2 hours');
insert into public.people (slug, display_name) values
  ('sc-ana', 'SC Ana'), ('sc-ana2', 'SC Ana Two'), ('sc-bo', 'SC Bo'), ('sc-none', 'SC None'), ('sc-hid', 'SC Hidden');
update public.people set hidden = true where slug = 'sc-hid';
insert into public.accounts (source, source_id, display_name, person_id)
select 'devpost', replace(slug, 'sc-', 'SCuser-'), display_name, id from public.people where slug like 'sc-%';

create table public.test_pages (username text primary key, html text not null);
create or replace function public.devpost_user_html(p_username text) returns text
language sql as $$ select html from public.test_pages where username = p_username $$;
create function public.test_page(p_github text) returns text language sql as $$
  select '<ul id="portfolio-user-links"><li><span class="ss-icon ss-link"></span> <a target="_blank" href="https://github.com/someone-else"> Website </a></li>'
    || case when p_github is null then '' else '<li> <span class="ss-icon ss-social ss-octocat"></span>
       <a target="_blank" rel="nofollow" href="https://github.com/' || p_github || '"> GitHub </a> </li>' end || '</ul>'
$$;
insert into public.test_pages values
  ('SCuser-ana', public.test_page('ana-codes')), ('SCuser-ana2', public.test_page('ANA-CODES')),
  ('SCuser-bo', public.test_page('bo-codes')), ('SCuser-none', public.test_page(null));

select is(public.linked_github(public.test_page('Ana-Codes')), 'ana-codes', 'reads the GitHub link');
select is(public.linked_github(public.test_page(null)), null, 'a website link to GitHub does not count');
select is(public.linked_github('<p>ss-octocat"></span><a href="https://github.com/x">'), null, 'only the links list counts');

set local role anon;
select throws_ok($$ select public.claim_with_github('SCuser-ana') $$, '42501', null, 'anon cannot claim');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e3';
select throws_like($$ select public.claim_with_github('SCuser-ana') $$, 'Sign in with GitHub again%', 'an email sign-in is not enough');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e2';
select throws_like($$ select public.claim_with_github('SCuser-bo') $$, 'Sign in with GitHub again%', 'an old GitHub sign-in is not enough');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
select is(public.my_github(), 'ana-codes', 'the username comes from the verified identity');
select is(public.claim_with_github('SCuser-bo'), 'github_different', 'someone else''s GitHub is refused');
select is(public.claim_with_github('SCuser-none'), 'github_missing', 'no GitHub link, no claim');
select is(public.claim_with_github('scuser-ana'), 'claimed', 'a matching GitHub claims the profile');
select is(public.claim_with_github('SCuser-ana2'), 'merged', 'a second matching account merges');
select is(public.claim_with_github('SCuser-ana'), 'claimed', 'claiming twice changes nothing');
reset role;
insert into public.bio_checks (kind, user_id, account_id, found)
select 'github', '00000000-0000-0000-0000-0000000000e1', id, false from public.accounts where source_id = 'SCuser-bo';
set local role authenticated;
select throws_like($$ select public.claim_with_github('SCuser-bo') $$, 'You''ve checked 5 times%', 'the hourly limit is shared with bio codes');

select is(public.my_result_emails(), false, 'emails are off by default');
reset role;
insert into public.hackathons (source, source_id, slug, title, url, ends_on) values
  ('test', 'sc1', 'sc-hack', 'SC Hack', 'https://example.com/sc', current_date - 9);
insert into public.rating_history (person_id, hackathon_id, ends_on, score_before, score_after)
select p.id, h.id, h.ends_on, 1000, 1100 from public.people p, public.hackathons h where p.slug = 'sc-ana' and h.slug = 'sc-hack';
set local role authenticated;
select is(public.set_result_emails(true), true, 'owners can opt in');
select throws_ok($$ select * from public.email_settings $$, '42501', null, 'tokens are never readable');
reset role;
select is((select outcome from public.result_emails), 'before_opt_in', 'events rated before opting in are never emailed');
set local role anon;
select is(public.stop_emails('00000000-0000-0000-0000-000000000000'), false, 'an unknown link does nothing');
reset role;
select set_config('test.token', (select token::text from public.email_settings), true);
set local role anon;
select is(public.stop_emails(current_setting('test.token')::uuid), true, 'one click unsubscribes without signing in');
reset role;
select is((select results from public.email_settings), false, 'and the setting is off');

set local role anon;
select is(public.find_hacker('scUSER-bo'), 'sc-bo', 'finds a hacker by username');
select is(public.find_hacker('sc-hid'), null, 'never a hidden one');
select is(public.head_to_head('sc-bo', 'sc-hid'), null, 'no comparison with a hidden person');
select is(public.head_to_head('sc-bo', 'sc-none') -> 'b' ->> 'name', 'SC None', 'compares two visible people');

select * from finish();
rollback;
