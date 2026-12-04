-- Run after all migrations in a development Supabase SQL Editor or with psql.
-- All fixtures and helper functions are rolled back; no test accounts are saved.
begin;

create function pg_temp.assert_true(ok boolean, message text)
returns void language plpgsql as $$
begin
  if ok is distinct from true then
    raise exception 'FAIL: %', message;
  end if;
end;
$$;

create function pg_temp.expect_error(statement text, expected_state text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Statement unexpectedly succeeded: %', statement;
exception when others then
  if SQLSTATE <> all(string_to_array(expected_state, ',')) then
    raise exception 'Expected SQLSTATE %, got %: %', expected_state, SQLSTATE, SQLERRM;
  end if;
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'seller-db-test@example.invalid'),
  ('00000000-0000-4000-8000-000000000002', 'buyer-db-test@example.invalid'),
  ('00000000-0000-4000-8000-000000000003', 'other-db-test@example.invalid');

select pg_temp.assert_true((select count(*) = 3 from public.profiles
  where id in ('00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000003')), 'Auth creates profiles');

-- Listing 1 and 5 are on sale; 2 is sold, 3's window is over, 4 was cancelled.
insert into public.listings (id, seller_id, restaurant_slug, swipe_count, total_price_in_cents,
    available_from, available_until, status)
values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'wingstop', 2,
    1500, now() + interval '1 day', now() + interval '1 day 2 hours', 'available'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'wingstop', 1,
    700, now() + interval '1 day', now() + interval '1 day 2 hours', 'sold_out'),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'wingstop', 1,
    700, now() - interval '1 day', now() - interval '22 hours', 'available'),
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'wingstop', 1,
    700, now() + interval '1 day', now() + interval '1 day 2 hours', 'cancelled'),
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001', 'chick-fil-a', 1,
    800, now() + interval '1 day', now() + interval '1 day 2 hours', 'available');

insert into public.orders (id, listing_id, buyer_id, pickup_at, order_details, budget_in_cents, status)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002', now() + interval '1 day 30 minutes',
    '2x 6 pc wings combo', 2140, 'completed'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005',
    '00000000-0000-4000-8000-000000000002', now() + interval '1 day 1 hour',
    'Spicy chicken sandwich meal', 1070, 'payment_pending');

select pg_temp.assert_true((select seller_id = '00000000-0000-4000-8000-000000000001'
    and restaurant_slug = 'wingstop' and swipe_count = 2 and total_in_cents = 1500
  from public.orders where id = '20000000-0000-4000-8000-000000000001'),
  'Orders copy the seller, restaurant, swipes, and price from the listing');

insert into public.payments (id, user_id, order_id, type, amount_in_cents, status) values
  ('30000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001', 'purchase', 1500, 'succeeded'),
  ('30000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001', 'sale', 1500, 'succeeded');

update public.listings set restaurant_slug = 'panda-express', total_price_in_cents = 900
where id = '10000000-0000-4000-8000-000000000001';
select pg_temp.assert_true((select restaurant_slug = 'wingstop' and total_in_cents = 1500
  from public.orders where id = '20000000-0000-4000-8000-000000000001'),
  'Orders keep their original restaurant and price');

-- A bundle sells once; a declined order frees it again.
select pg_temp.expect_error($q$insert into public.orders
  (listing_id, buyer_id, pickup_at, order_details, budget_in_cents) values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
    now() + interval '1 day 30 minutes', 'Wings', 2140)$q$, '23505');
insert into public.orders (listing_id, buyer_id, pickup_at, order_details, budget_in_cents,
    status, decline_reason)
values ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000003',
  now() + interval '1 day 30 minutes', 'Nuggets', 1070, 'declined', 'item_unavailable');

-- Invalid orders.
select pg_temp.expect_error($q$insert into public.orders
  (listing_id, buyer_id, pickup_at, order_details, budget_in_cents) values
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003',
    now() + interval '1 day 30 minutes', 'Wings', 1070)$q$, '23514');
select pg_temp.expect_error($q$insert into public.orders
  (listing_id, buyer_id, pickup_at, order_details, budget_in_cents) values
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000003',
    now() + interval '1 day 2 hours', 'Wings', 1070)$q$, '23514');
select pg_temp.expect_error($q$insert into public.orders
  (listing_id, buyer_id, pickup_at, order_details, budget_in_cents) values
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000003',
    now() + interval '1 day 1 hour 50 minutes', 'Too late in the window', 1070)$q$, '23514');
select pg_temp.expect_error($q$insert into public.orders
  (listing_id, buyer_id, pickup_at, order_details, budget_in_cents) values
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001',
    now() + interval '1 day 30 minutes', 'My own listing', 1070)$q$, '23514');
select pg_temp.expect_error($q$insert into public.orders
  (listing_id, buyer_id, pickup_at, order_details, budget_in_cents) values
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000003',
    now() + interval '1 day 30 minutes', '   ', 1070)$q$, '23514');
select pg_temp.expect_error($q$update public.orders set status = 'declined'
  where id = '20000000-0000-4000-8000-000000000002'$q$, '23514');
select pg_temp.expect_error($q$update public.orders set decline_reason = 'other'
  where id = '20000000-0000-4000-8000-000000000002'$q$, '23514');
select pg_temp.expect_error($q$update public.orders set swipe_count = 1
  where id = '20000000-0000-4000-8000-000000000001'$q$, '23514');
select pg_temp.expect_error($q$update public.orders set order_details = 'Something else'
  where id = '20000000-0000-4000-8000-000000000001'$q$, '23514');

-- Invalid listings.
select pg_temp.expect_error($q$update public.listings set total_price_in_cents = 0
  where id = '10000000-0000-4000-8000-000000000001'$q$, '23514');
select pg_temp.expect_error($q$update public.listings set swipe_count = 3
  where id = '10000000-0000-4000-8000-000000000001'$q$, '23514');
select pg_temp.expect_error($q$update public.listings set restaurant_slug = 'Test Restaurant'
  where id = '10000000-0000-4000-8000-000000000001'$q$, '23514');
select pg_temp.expect_error($q$update public.listings set available_until = available_from + interval '15 minutes'
  where id = '10000000-0000-4000-8000-000000000001'$q$, '23514');
select pg_temp.expect_error($q$delete from public.listings
  where id = '10000000-0000-4000-8000-000000000001'$q$, '23503,23001');
select pg_temp.expect_error($q$update public.payments set amount_in_cents = -1
  where id = '30000000-0000-4000-8000-000000000001'$q$, '23514');

-- Order chat. Order 2 is accepted, so its buyer and seller can message about it.
update public.orders set status = 'confirmed' where id = '20000000-0000-4000-8000-000000000002';
insert into public.order_messages (order_id, sender_id, body) values
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', 'Is 12:30 still good?'),
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Yes, ordering at 12:15');
update public.orders set grubhub_order_number = '4821', pickup_name = 'Max'
where id = '20000000-0000-4000-8000-000000000002';
insert into public.order_messages (order_id, sender_id, body, kind) values
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Order #4821 under Max', 'order_details');
select pg_temp.assert_true((select count(*) = 3 from public.order_messages where order_id = '20000000-0000-4000-8000-000000000002'),
  'The buyer and seller can message about an accepted order');

select pg_temp.expect_error($q$insert into public.order_messages (order_id, sender_id, body) values
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', 'Hi')$q$, '23514');
select pg_temp.expect_error($q$insert into public.order_messages (order_id, sender_id, body, kind) values
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', 'Order #1 under Me', 'order_details')$q$, '23514');
select pg_temp.expect_error($q$insert into public.order_messages (order_id, sender_id, body) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', 'Thanks!')$q$, '23514');
select pg_temp.expect_error($q$insert into public.order_messages (order_id, sender_id, body) values
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', '   ')$q$, '23514');
select pg_temp.expect_error($q$update public.order_messages set body = 'Edited'
  where order_id = '20000000-0000-4000-8000-000000000002'$q$, '23514');
select pg_temp.expect_error($q$update public.orders set grubhub_order_number = '99'
  where id = '20000000-0000-4000-8000-000000000001'$q$, '23514');

-- School-email signup hook (Supabase Auth calls it before creating a user).
select pg_temp.assert_true(public.hook_restrict_signup_by_email_domain(
  '{"user": {"email": " Student@Temple.EDU "}}') = '{}'::jsonb, 'School emails can sign up');
select pg_temp.assert_true((select bool_and(public.hook_restrict_signup_by_email_domain(
    jsonb_build_object('user', jsonb_build_object('email', email))) -> 'error' ->> 'http_code' = '403')
  from unnest(array['someone@gmail.com', 'a@b@temple.edu', 'x@nottemple.edu',
    'x@temple.edu.example.com', 'x@students.temple.edu', 'temple.edu', '']) as email),
  'Other addresses cannot sign up');
select pg_temp.assert_true(public.hook_restrict_signup_by_email_domain('{"user": {}}') ? 'error',
  'Signups without an email are rejected');
select pg_temp.assert_true(
  has_function_privilege('supabase_auth_admin', 'public.hook_restrict_signup_by_email_domain(jsonb)', 'execute')
    and has_table_privilege('supabase_auth_admin', 'public.allowed_email_domains', 'select'),
  'Supabase Auth can run the signup hook');

-- Login rate limits.
select pg_temp.assert_true((select bool_and(public.record_auth_attempt(
    'rate-db-test@temple.edu', 'send_code', 5, interval '1 hour')) from generate_series(1, 5)),
  'The first five code requests are allowed');
select pg_temp.assert_true(not public.record_auth_attempt(
    'rate-db-test@temple.edu', 'send_code', 5, interval '1 hour'), 'A sixth code request is refused');
select pg_temp.assert_true(public.record_auth_attempt(
    'rate-db-test@temple.edu', 'verify_code', 5, interval '1 hour'), 'Limits are counted per kind');
select pg_temp.assert_true(public.record_auth_attempt(
    'other-rate-db-test@temple.edu', 'send_code', 5, interval '1 hour'), 'Limits are counted per email');
select pg_temp.assert_true((select count(*) = 7 from public.auth_attempts
  where email like '%rate-db-test@temple.edu'), 'Refused requests are not recorded');

-- Test real database roles, not just queries run as the database owner.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select pg_temp.assert_true((select count(*) = 1 from public.profiles), 'Only own profile is visible');
select pg_temp.assert_true((select count(*) = 2 from public.orders), 'Buyer sees their orders');
select pg_temp.assert_true((select count(*) = 1 from public.payments), 'Buyer sees only their payment');
select pg_temp.assert_true((select count(*) = 3 from public.order_messages), 'Buyer reads their order chat');
select pg_temp.expect_error($q$insert into public.order_messages (order_id, sender_id, body) values
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', 'Direct insert')$q$, '42501');
select pg_temp.assert_true((select count(*) = 2 from public.listings
  where seller_id = '00000000-0000-4000-8000-000000000001'),
  'Marketplace hides ended, sold-out, and cancelled listings');

update public.profiles set display_name = 'Test buyer'
where id = '00000000-0000-4000-8000-000000000002';
select pg_temp.assert_true((select display_name = 'Test buyer' from public.profiles),
  'Users can update their own display name');
select pg_temp.expect_error($q$update public.orders set status = 'completed'$q$, '42501');
select pg_temp.expect_error($q$update public.payments set status = 'succeeded'$q$, '42501');
select pg_temp.expect_error($q$update public.listings set status = 'sold_out'$q$, '42501');
select pg_temp.expect_error('select * from public.auth_attempts', '42501');
select pg_temp.expect_error('select * from public.allowed_email_domains', '42501');
select pg_temp.expect_error($q$select public.record_auth_attempt('x@temple.edu', 'send_code', 5, interval '1 hour')$q$, '42501');
select pg_temp.expect_error($q$select public.hook_restrict_signup_by_email_domain('{}')$q$, '42501');
select pg_temp.expect_error($q$insert into public.listings (seller_id, restaurant_slug, swipe_count,
    total_price_in_cents, available_from, available_until) values
  ('00000000-0000-4000-8000-000000000002', 'wingstop', 1, 700,
    now() + interval '1 day', now() + interval '1 day 1 hour')$q$, '42501');

select pg_temp.expect_error($q$insert into public.seller_ratings
  (order_id, buyer_id, seller_id, rating) values
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000001', 5)$q$, '42501');
select pg_temp.expect_error($q$insert into public.seller_ratings
  (order_id, buyer_id, seller_id, rating) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000001', 6)$q$, '23514');
select pg_temp.expect_error($q$insert into public.seller_ratings
  (order_id, buyer_id, seller_id, rating) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000003', 5)$q$, '23503');

insert into public.seller_ratings (order_id, buyer_id, seller_id, rating) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000001', 5);
select pg_temp.expect_error($q$insert into public.seller_ratings
  (order_id, buyer_id, seller_id, rating) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000001', 4)$q$, '23505');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
select pg_temp.assert_true((select count(*) = 1 from public.orders),
  'Other users see only their own (declined) order');
select pg_temp.assert_true((select count(*) = 0 from public.payments), 'Other users cannot read payments');
select pg_temp.assert_true((select count(*) = 0 from public.order_messages),
  'Other users cannot read someone else''s order chat');
update public.seller_ratings set rating = 1
where order_id = '20000000-0000-4000-8000-000000000001';
select pg_temp.assert_true((select rating = 5 from public.seller_ratings
  where order_id = '20000000-0000-4000-8000-000000000001'), 'Other users cannot edit a rating');
select pg_temp.expect_error($q$insert into public.seller_ratings
  (order_id, buyer_id, seller_id, rating) values
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000001', 5)$q$, '42501');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select pg_temp.assert_true((select count(*) = 3 from public.orders), 'Seller sees their sales');
select pg_temp.assert_true((select count(*) = 3 from public.order_messages), 'Seller reads their order chat');
select pg_temp.assert_true((select count(*) = 1 from public.payments), 'Seller sees only their payment');
select pg_temp.assert_true((select count(*) = 5 from public.listings
  where seller_id = '00000000-0000-4000-8000-000000000001'), 'Seller sees all their listings');

reset role;
set local role anon;
select pg_temp.expect_error('select * from public.profiles', '42501');
select pg_temp.expect_error('select * from public.listings', '42501');
select pg_temp.expect_error('select * from public.orders', '42501');
select pg_temp.expect_error('select * from public.payments', '42501');
select pg_temp.expect_error('select * from public.seller_ratings', '42501');
select pg_temp.expect_error('select * from public.order_messages', '42501');
select pg_temp.expect_error('select * from public.auth_attempts', '42501');
select pg_temp.expect_error($q$select public.record_auth_attempt('x@temple.edu', 'send_code', 5, interval '1 hour')$q$, '42501');
reset role;

rollback;
select 'Database checks passed; test data rolled back.' as result;
