-- DEMO DATA ONLY. Do not run against a real production database.
--
-- Adds 8 fake sellers and 50 fake listings spread unevenly across the 10 marketplace
-- restaurants, so the marketplace looks busy for a demo. Paste the whole file into the
-- Supabase SQL editor and click Run.
--
-- Safe to run again: it removes the previous demo listings first, then makes fresh ones
-- dated from today (campus time). Run it on the morning of the demo so every listing is
-- still open. Listings are spread over today and the next 3 days.
--
-- The fake sellers can't sign in (they have no password and fake emails), so nobody can
-- accept an order placed on a demo listing. To demo the seller side, use real accounts.
--
-- To remove all demo data, run the "Remove demo data" block at the bottom on its own.
begin;

-- Fake sellers ----------------------------------------------------------------------------

create temporary table demo_sellers (id uuid, email text, display_name text) on commit drop;
insert into demo_sellers values
  ('d0000000-0000-4000-8000-000000000001', 'demo-seller-1@owlswipe.invalid', 'Jordan M.'),
  ('d0000000-0000-4000-8000-000000000002', 'demo-seller-2@owlswipe.invalid', 'Priya S.'),
  ('d0000000-0000-4000-8000-000000000003', 'demo-seller-3@owlswipe.invalid', 'Marcus T.'),
  ('d0000000-0000-4000-8000-000000000004', 'demo-seller-4@owlswipe.invalid', 'Aaliyah R.'),
  ('d0000000-0000-4000-8000-000000000005', 'demo-seller-5@owlswipe.invalid', 'Kevin L.'),
  ('d0000000-0000-4000-8000-000000000006', 'demo-seller-6@owlswipe.invalid', 'Sofia G.'),
  ('d0000000-0000-4000-8000-000000000007', 'demo-seller-7@owlswipe.invalid', 'Ethan W.'),
  ('d0000000-0000-4000-8000-000000000008', 'demo-seller-8@owlswipe.invalid', 'Nadia K.');

-- Inserting into auth.users directly skips the signup email and the school-email hook.
-- The on_auth_user_created trigger makes each seller's profile.
insert into auth.users (
  instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, now(), now(), now(),
  '{"provider": "email", "providers": ["email"]}', '{}',
  '', '', '', ''
from demo_sellers
on conflict (id) do nothing;

insert into public.profiles (id) select id from demo_sellers on conflict (id) do nothing;
update public.profiles p set display_name = s.display_name from demo_sellers s where p.id = s.id;

-- Clear old demo listings ------------------------------------------------------------------

-- Listings that already have orders can't be deleted, so those are cancelled instead.
update public.listings set status = 'cancelled'
where seller_id in (select id from demo_sellers) and status = 'available'
  and exists (select 1 from public.orders o where o.listing_id = listings.id);
delete from public.listings l
where l.seller_id in (select id from demo_sellers)
  and not exists (select 1 from public.orders o where o.listing_id = l.id);

-- 50 listings --------------------------------------------------------------------------------

-- How many listings each restaurant gets (adds up to 50).
create temporary table demo_counts (slug text, how_many int) on commit drop;
insert into demo_counts values
  ('chick-fil-a', 9), ('panda-express', 7), ('wingstop', 6), ('halal-shack', 6),
  ('panera-bread', 5), ('twisted-taco', 5), ('burgerfi', 4), ('saladworks', 3),
  ('freshens', 3), ('zen', 2);

-- Same "random" listings every run, so the demo looks the same each time.
select setseed(0.42);

with campus as (
  select (now() at time zone 'America/New_York')::date as today
),
slots as (
  select c.slug, row_number() over () as n
  from demo_counts c, generate_series(1, c.how_many)
),
picks as (
  select
    slug,
    n,
    -- Mostly 1-swipe listings, about a third doubles.
    case when random() < 0.35 then 2 else 1 end as swipes,
    -- Every 4th listing is today, the rest are 1–3 days out.
    case when n % 4 = 0 then 0 else 1 + floor(random() * 3)::int end as day_offset,
    random() as r_start,
    random() as r_length,
    random() as r_price,
    floor(random() * 8)::int + 1 as seller_number
  from slots
),
windows as (
  select
    p.*,
    -- Today's listings start 11 AM–3 PM and stay open until 7 PM, so they're still
    -- bookable during the demo. Other days start 7 AM–4:30 PM in 30-minute steps.
    case when day_offset = 0
      then 660 + floor(r_start * 9)::int * 30
      else 420 + floor(r_start * 20)::int * 30
    end as from_minute
  from picks p
),
windows2 as (
  select
    w.*,
    case when day_offset = 0
      then 1140
      -- 1 to 4 hours long, never past 7 PM.
      else least(1140, from_minute + 60 + floor(r_length * 7)::int * 30)
    end as until_minute
  from windows w
)
insert into public.listings
  (seller_id, restaurant_slug, swipe_count, total_price_in_cents, available_from, available_until)
select
  ('d0000000-0000-4000-8000-00000000000' || seller_number)::uuid,
  slug,
  swipes,
  -- 55%–95% of what the swipes are worth ($10.70 each), rounded to a quarter.
  round(swipes * 1070 * (0.55 + r_price * 0.40) / 25) * 25,
  ((campus.today + day_offset) + make_interval(mins => from_minute)) at time zone 'America/New_York',
  ((campus.today + day_offset) + make_interval(mins => until_minute)) at time zone 'America/New_York'
from windows2, campus;

-- Quick check: shows how many demo listings each restaurant got.
select restaurant_slug, count(*) as listings
from public.listings
where seller_id in (select id from demo_sellers) and status = 'available'
group by restaurant_slug
order by listings desc;

commit;

-- Remove demo data -----------------------------------------------------------------------
-- Run this block on its own after the demo. Demo listings that have orders are left
-- cancelled (and their sellers kept), because orders can't point at deleted rows.
--
-- begin;
-- update public.listings set status = 'cancelled'
--   where seller_id::text like 'd0000000-0000-4000-8000-%' and status = 'available';
-- delete from public.listings l
--   where l.seller_id::text like 'd0000000-0000-4000-8000-%'
--   and not exists (select 1 from public.orders o where o.listing_id = l.id);
-- delete from public.profiles p
--   where p.id::text like 'd0000000-0000-4000-8000-%'
--   and not exists (select 1 from public.listings l where l.seller_id = p.id)
--   and not exists (select 1 from public.orders o where o.buyer_id = p.id or o.seller_id = p.id);
-- delete from auth.users u
--   where u.id::text like 'd0000000-0000-4000-8000-%'
--   and not exists (select 1 from public.profiles p where p.id = u.id);
-- commit;
