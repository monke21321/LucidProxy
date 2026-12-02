-- Database security tests: RLS isolation between users, plan limits, Google-only
-- review URLs, slug immutability, scan tracking/dedupe, pausing on downgrade or
-- cancellation, and cascade deletes. Run with: npm run test:db
\set ON_ERROR_STOP on
\set QUIET on

-- Expect a statement to fail with an error message matching a pattern.
create or replace procedure pg_temp.expect_error(p_sql text, p_pattern text)
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm !~* p_pattern then
      raise exception 'FAIL: % -> wrong error: %', p_sql, sqlerrm;
    end if;
    raise notice 'ok (blocked): % -> %', left(p_sql, 70), sqlerrm;
    return;
  end;
  raise exception 'FAIL: expected error for: %', p_sql;
end;
$$;
grant execute on procedure pg_temp.expect_error(text, text) to public;

create or replace function pg_temp.assert(p_cond boolean, p_msg text) returns void
language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FAIL: %', p_msg; end if;
  raise notice 'ok: %', p_msg;
end;
$$;
grant execute on function pg_temp.assert(boolean, text) to public;

-- ---------------------------------------------------------------- signup
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alice@example.com', '{"full_name":" Alice ","timezone":"America/New_York"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bob@example.com', '{"full_name":"Bob","timezone":"Mars/Base"}');

select pg_temp.assert((select count(*) from public.profiles) = 2, 'profiles created on signup');
select pg_temp.assert((select timezone from public.profiles where email = 'bob@example.com') = 'UTC', 'invalid tz falls back to UTC');
select pg_temp.assert((select full_name from public.profiles where email = 'alice@example.com') = 'Alice', 'name trimmed');

-- ---------------------------------------------------------------- URL validation
select pg_temp.assert('https://g.page/r/CbXyz123/review' ~* '^https://([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)([/?#]|$)', 'g.page allowed');
select pg_temp.assert('https://search.google.com/local/writereview?placeid=ChIJ123' ~* '^https://([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)([/?#]|$)', 'search.google.com allowed');
select pg_temp.assert('https://www.google.co.uk/maps/place/x' ~* '^https://([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)([/?#]|$)', 'google.co.uk allowed');
select pg_temp.assert('https://maps.app.goo.gl/abc' ~* '^https://([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)([/?#]|$)', 'maps.app.goo.gl allowed');
select pg_temp.assert(not ('https://evil.com/' ~* '^https://([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)([/?#]|$)'), 'evil.com rejected');
select pg_temp.assert(not ('https://google.com.evil.com/' ~* '^https://([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)([/?#]|$)'), 'google.com.evil.com rejected');
select pg_temp.assert(not ('https://google.com@evil.com/' ~* '^https://([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)([/?#]|$)'), 'userinfo trick rejected');
select pg_temp.assert(not ('http://g.page/r/x' ~* '^https://([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)([/?#]|$)'), 'plain http rejected');
select pg_temp.assert(not ('https://notgoogle.com/' ~* '^https://([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)([/?#]|$)'), 'notgoogle.com rejected');

-- ---------------------------------------------------------------- alice, no plan
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);

call pg_temp.expect_error($$insert into public.businesses (name, business_type, google_review_url) values ('Cafe', 'Cafe', 'https://g.page/r/abc/review')$$, 'active subscription is required');
call pg_temp.expect_error($$insert into public.subscriptions (id, user_id, status, plan) values ('sub_x', 'aaaaaaaa-0000-0000-0000-000000000001', 'active', 'business')$$, 'permission denied');
call pg_temp.expect_error($$select * from public.customers$$, 'permission denied');
call pg_temp.expect_error($$insert into public.events (business_id, user_id, event_type) values (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000001', 'qr_scan')$$, 'permission denied');
call pg_temp.expect_error($$select * from public.resolve_review_link('abcdefgh', 'qr_scan')$$, 'permission denied');
call pg_temp.expect_error($$select public.active_plan('aaaaaaaa-0000-0000-0000-000000000001')$$, 'permission denied');
call pg_temp.expect_error($$update public.profiles set email = 'x@evil.com'$$, 'permission denied');
call pg_temp.expect_error($$update public.profiles set timezone = 'Nowhere/Land'$$, 'Unknown time zone');
update public.profiles set full_name = 'Alice Smith', timezone = 'Europe/London';
select pg_temp.assert((select full_name from public.profiles) = 'Alice Smith', 'alice updates own profile; sees only own profile row');
select pg_temp.assert((select count(*) from public.profiles) = 1, 'alice sees exactly one profile');

-- ---------------------------------------------------------------- give alice starter
reset role;
insert into public.subscriptions (id, user_id, status, plan, price_id)
values ('sub_alice', 'aaaaaaaa-0000-0000-0000-000000000001', 'active', 'starter', 'price_starter');

set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);

call pg_temp.expect_error($$insert into public.businesses (name, business_type, google_review_url) values ('Cafe', 'Cafe', 'https://evil.com/review')$$, 'check constraint');
call pg_temp.expect_error($$insert into public.businesses (name, business_type, google_review_url, slug) values ('Cafe', 'Cafe', 'https://g.page/r/abc/review', 'myslug')$$, 'permission denied');
call pg_temp.expect_error($$insert into public.businesses (name, business_type, google_review_url, logo_path) values ('Cafe', 'Cafe', 'https://g.page/r/abc/review', 'bbbbbbbb-0000-0000-0000-000000000002/x.png')$$, 'check constraint');

insert into public.businesses (name, business_type, google_review_url, qr_fg_color, qr_bg_color, qr_include_logo, logo_path)
values ('  Alice Cafe ', 'Cafe', 'https://g.page/r/abc/review', '#ff0000', '#00ff00', true, 'aaaaaaaa-0000-0000-0000-000000000001/logo.png');

select pg_temp.assert((select count(*) from public.businesses) = 1, 'alice created a business');
select pg_temp.assert((select name from public.businesses) = 'Alice Cafe', 'business name trimmed');
select pg_temp.assert((select slug ~ '^[a-z0-9]{8}$' from public.businesses), 'slug generated');
select pg_temp.assert((select user_id from public.businesses) = 'aaaaaaaa-0000-0000-0000-000000000001', 'user_id defaulted to auth.uid()');
select pg_temp.assert((select qr_fg_color = '#0B1530' and not qr_include_logo from public.businesses), 'starter cannot customise QR');

call pg_temp.expect_error($$insert into public.businesses (name, business_type, google_review_url) values ('Cafe 2', 'Cafe', 'https://g.page/r/def/review')$$, 'Starter plan includes up to 1 business\.');
call pg_temp.expect_error($$update public.businesses set slug = 'hijacked'$$, 'permission denied');
call pg_temp.expect_error($$update public.businesses set user_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, 'permission denied');
update public.businesses set name = 'Alice Coffee', location = 'Downtown';
select pg_temp.assert((select name || '/' || location from public.businesses) = 'Alice Coffee/Downtown', 'alice edits own business');

select slug as alice_slug, id as alice_biz from public.businesses \gset

-- ---------------------------------------------------------------- bob cannot touch alice's data
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);
select pg_temp.assert((select count(*) from public.businesses) = 0, 'bob cannot see alice''s business');
update public.businesses set name = 'pwned' where id = :'alice_biz';
delete from public.businesses where id = :'alice_biz';
select pg_temp.assert((select count(*) from public.subscriptions) = 0, 'bob cannot see alice''s subscription');
select pg_temp.assert((select count(*) from public.profiles) = 1, 'bob sees only his profile');
call pg_temp.expect_error($$insert into public.businesses (name, business_type, google_review_url, user_id) values ('x', 'x', 'https://g.page/r/x', 'aaaaaaaa-0000-0000-0000-000000000001')$$, 'permission denied');

-- storage policies
insert into storage.objects (bucket_id, name) values ('logos', 'bbbbbbbb-0000-0000-0000-000000000002/logo.png');
call pg_temp.expect_error($$insert into storage.objects (bucket_id, name) values ('logos', 'aaaaaaaa-0000-0000-0000-000000000001/evil.png')$$, 'row-level security');
select pg_temp.assert((select count(*) from storage.objects) = 1, 'bob sees only his own logo objects');

-- ---------------------------------------------------------------- anon
set role anon;
call pg_temp.expect_error($$select * from public.businesses$$, 'permission denied');
call pg_temp.expect_error($$select * from public.events$$, 'permission denied');
call pg_temp.expect_error($$select * from public.analytics_totals()$$, 'permission denied');

reset role;
select pg_temp.assert((select name from public.businesses where id = :'alice_biz') = 'Alice Coffee', 'alice''s business untouched by bob');

-- ---------------------------------------------------------------- redirects & tracking (service role)
set role service_role;
select * from public.resolve_review_link(:'alice_slug', 'qr_scan', 'mobile', 'visitor1');
select pg_temp.assert((select count(*) from public.events) = 1, 'scan recorded');
select * from public.resolve_review_link(upper(:'alice_slug'), 'qr_scan', 'mobile', 'visitor1');
select pg_temp.assert((select count(*) from public.events) = 1, 'repeat scan within 30 min deduplicated (slug case-insensitive)');
select * from public.resolve_review_link(:'alice_slug', 'link_click', 'desktop', 'visitor1');
select * from public.resolve_review_link(:'alice_slug', 'qr_scan', 'tablet', 'visitor2');
select * from public.resolve_review_link(:'alice_slug', 'qr_scan', 'bogus', null);
select * from public.resolve_review_link(:'alice_slug', 'qr_scan', 'mobile', 'visitor3', false);
select pg_temp.assert((select count(*) from public.events) = 4, 'distinct visitors / types recorded, bots (p_record=false) skipped');
select pg_temp.assert((select count(*) from public.events where device = 'unknown') = 1, 'unknown device normalised');
select pg_temp.assert((select status from public.resolve_review_link('zzzzzzzz', 'qr_scan')) = 'not_found', 'unknown slug -> not_found');
select pg_temp.assert((select status from public.resolve_review_link('../../etc', 'qr_scan')) = 'not_found', 'malformed slug -> not_found');
select pg_temp.assert((select review_url from public.resolve_review_link(:'alice_slug', 'qr_scan', 'mobile', 'visitor1')) = 'https://g.page/r/abc/review', 'returns google url');
call pg_temp.expect_error($$select * from public.resolve_review_link('abcdefgh', 'purchase')$$, 'Invalid event type');

-- ---------------------------------------------------------------- analytics
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select pg_temp.assert((select count(*) from public.analytics_daily(7, null, 'Europe/London')) = 7, 'daily series has 7 rows incl. zero days');
select pg_temp.assert((select sum(qr_scans) from public.analytics_daily(7, null, 'Europe/London')) = 3, 'daily scans sum = 3');
select pg_temp.assert((select sum(link_clicks) from public.analytics_daily(30, :'alice_biz', 'UTC')) = 1, 'daily clicks filtered by business');
select pg_temp.assert((select qr_scans = 3 and link_clicks = 1 from public.analytics_totals()), 'totals');
select pg_temp.assert((select (analytics_breakdown(30, null, 'UTC') -> 'devices' ->> 'mobile')::int = 1), 'device breakdown');
select pg_temp.assert((select qr_scans_total = 3 from public.analytics_by_business(30, 'UTC')), 'by-business totals');
select pg_temp.assert((select count(*) from public.analytics_export(30, 'UTC')) >= 1, 'export rows');
select pg_temp.assert((select count(*) from public.events) = 4, 'alice sees her events');

select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);
select pg_temp.assert((select qr_scans = 0 and link_clicks = 0 from public.analytics_totals()), 'bob sees zero totals');
select pg_temp.assert((select count(*) from public.events) = 0, 'bob cannot read alice''s events');
select pg_temp.assert((select coalesce(sum(qr_scans), 0) from public.analytics_daily(30, :'alice_biz', 'UTC')) = 0, 'bob cannot read alice''s daily stats by id');

-- ---------------------------------------------------------------- upgrade to pro
reset role;
update public.subscriptions set plan = 'pro' where id = 'sub_alice';
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
insert into public.businesses (name, business_type, google_review_url, qr_fg_color, qr_include_logo)
values ('Alice Bakery', 'Bakery', 'https://search.google.com/local/writereview?placeid=ChIJ1', '#1d4ed8', true);
insert into public.businesses (name, business_type, google_review_url) values ('Alice Bar', 'Bar', 'https://g.page/r/bar/review');
select pg_temp.assert((select qr_fg_color = '#1D4ED8' and qr_include_logo from public.businesses where name = 'Alice Bakery'), 'pro can customise QR');
call pg_temp.expect_error($$insert into public.businesses (name, business_type, google_review_url) values ('Four', 'x', 'https://g.page/r/x')$$, 'Pro plan includes up to 3 businesses\.');

select slug as bar_slug from public.businesses where name = 'Alice Bar' \gset

-- ---------------------------------------------------------------- downgrade & cancel
reset role;
update public.subscriptions set plan = 'starter' where id = 'sub_alice';
set role service_role;
select pg_temp.assert((select status from public.resolve_review_link(:'alice_slug', 'qr_scan')) = 'ok', 'oldest business stays live after downgrade');
select pg_temp.assert((select status from public.resolve_review_link(:'bar_slug', 'qr_scan')) = 'inactive', 'over-limit business paused after downgrade');
reset role;
update public.subscriptions set status = 'canceled' where id = 'sub_alice';
set role service_role;
select pg_temp.assert((select status from public.resolve_review_link(:'alice_slug', 'qr_scan')) = 'inactive', 'canceled plan pauses codes');
select pg_temp.assert((select count(*) from public.events) = 5, 'paused codes record nothing');

-- ---------------------------------------------------------------- account deletion cascades
reset role;
delete from auth.users where email = 'alice@example.com';
select pg_temp.assert((select count(*) from public.businesses) = 0, 'businesses removed with account');
select pg_temp.assert((select count(*) from public.events) = 0, 'events removed with account');
select pg_temp.assert((select count(*) from public.subscriptions) = 0, 'subscriptions removed with account');

\echo ALL TESTS PASSED
