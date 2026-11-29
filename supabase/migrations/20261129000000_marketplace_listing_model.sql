-- Matches the database to how the marketplace and sell page work:
--   * A listing is one bundle of 1 or 2 swipes at one restaurant, sold whole, for a total
--     price, during a window when the seller can place the order (available_from/until).
--   * An order reserves that bundle for a 15-minute pickup slot inside the window, with
--     the buyer's typed order. The seller accepts (confirmed) or declines it with a reason.
-- Restaurants are identified by the slugs in lib/restaurants.ts.
--
-- Run once, after 20261127000000_initial_schema.sql, before any real listings or orders exist.
begin;

do $$
begin
  if exists (select 1 from public.listings) or exists (select 1 from public.orders) then
    raise exception 'This migration expects empty listings and orders tables. Nothing was changed.';
  end if;
end;
$$;

-- These depend on columns that change below; they are recreated at the end.
drop policy listings_read on public.listings;
drop index public.listings_marketplace_idx;
drop trigger preserve_order_details on public.orders;
drop function public.set_order_snapshot();

-- Listings ---------------------------------------------------------------------------------

alter table public.listings rename column location to restaurant_slug;
alter table public.listings drop constraint listings_location_check;
alter table public.listings add constraint listings_restaurant_slug_check
  check (restaurant_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

alter table public.listings rename column available_at to available_from;
alter table public.listings add column available_until timestamptz not null;
alter table public.listings add constraint listings_window_check
  check (available_until >= available_from + interval '30 minutes');

-- The bundle is sold whole, so status ('available' → 'sold_out') replaces a stock count.
alter table public.listings drop column quantity_available;
alter table public.listings add column swipe_count smallint not null
  check (swipe_count between 1 and 2);

alter table public.listings rename column price_in_cents to total_price_in_cents;
alter table public.listings rename constraint listings_price_in_cents_check
  to listings_total_price_in_cents_check;

create index listings_marketplace_idx on public.listings (restaurant_slug, available_until)
  where status = 'available';

create policy listings_read on public.listings for select to authenticated
  using (seller_id = (select auth.uid()) or
    (status = 'available' and available_until > now()));

-- Orders -----------------------------------------------------------------------------------

-- The total is now a snapshot of the listing's bundle price, not quantity × unit price.
alter table public.orders drop column total_in_cents;
alter table public.orders rename column price_in_cents to total_in_cents;
alter table public.orders rename constraint orders_price_in_cents_check to orders_total_in_cents_check;

alter table public.orders rename column quantity to swipe_count;
alter table public.orders drop constraint orders_quantity_check;
alter table public.orders add constraint orders_swipe_count_check check (swipe_count between 1 and 2);

alter table public.orders rename column location to restaurant_slug;

-- The buyer's chosen slot, no longer a copy of the listing's time.
alter table public.orders rename column available_at to pickup_at;

alter table public.orders
  -- Exactly what the buyer wants the seller to order.
  add column order_details text not null
    check (char_length(trim(order_details)) between 1 and 300),
  -- Swipe value × swipe count at the pickup time; the order has to fit it.
  add column budget_in_cents integer not null check (budget_in_cents > 0),
  add column decline_reason text
    check (decline_reason in ('over_budget', 'item_unavailable', 'unclear', 'other')),
  add column decline_note text not null default '' check (char_length(decline_note) <= 200);

alter table public.orders drop constraint orders_status_check;
alter table public.orders add constraint orders_status_check check (status in (
  'payment_pending', 'awaiting_seller', 'confirmed', 'declined', 'completed', 'cancelled', 'reported'));
alter table public.orders add constraint orders_decline_reason_status_check
  check ((status = 'declined') = (decline_reason is not null));

-- A bundle can only be sold once. Declined and cancelled orders free it up again.
create unique index orders_one_active_per_listing on public.orders (listing_id)
  where status not in ('declined', 'cancelled');

create function public.set_order_snapshot()
returns trigger language plpgsql set search_path = '' as $$
declare
  listing public.listings%rowtype;
begin
  if TG_OP = 'INSERT' then
    select * into strict listing from public.listings where id = new.listing_id;
    if listing.status <> 'available' then
      raise exception 'This listing is no longer available' using errcode = '23514';
    end if;
    if new.pickup_at < listing.available_from
        or new.pickup_at + interval '15 minutes' > listing.available_until then
      raise exception 'The pickup time is outside the listing''s window' using errcode = '23514';
    end if;
    new.seller_id := listing.seller_id;
    new.restaurant_slug := listing.restaurant_slug;
    new.swipe_count := listing.swipe_count;
    new.total_in_cents := listing.total_price_in_cents;
  elsif row(new.listing_id, new.buyer_id, new.seller_id, new.swipe_count, new.restaurant_slug,
            new.pickup_at, new.total_in_cents, new.order_details, new.budget_in_cents, new.created_at)
    is distinct from
        row(old.listing_id, old.buyer_id, old.seller_id, old.swipe_count, old.restaurant_slug,
            old.pickup_at, old.total_in_cents, old.order_details, old.budget_in_cents, old.created_at) then
    raise exception 'Purchase details cannot be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.set_order_snapshot() from public, anon, authenticated;
create trigger preserve_order_details
  before insert or update on public.orders
  for each row execute function public.set_order_snapshot();

commit;
