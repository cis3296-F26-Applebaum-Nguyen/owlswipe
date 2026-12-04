begin;

-- A durable operation bridges PostgreSQL transactions and Stripe API calls.
create table public.payment_sessions (
  id uuid primary key,
  user_id uuid not null references public.profiles(id),
  order_id uuid unique references public.orders(id),
  purpose text not null check (purpose in ('deposit', 'purchase')),
  method text not null check (method in ('card', 'wallet')),
  amount_in_cents integer not null check (amount_in_cents > 0),
  refunded_in_cents integer not null default 0 check (refunded_in_cents >= 0 and refunded_in_cents <= amount_in_cents),
  status text not null default 'pending' check (status in
    ('pending', 'authorized', 'capturing', 'succeeded', 'cancelling', 'cancelled')),
  checkout_id text unique,
  intent_id text unique,
  decline_reason text check (decline_reason in ('over_budget', 'item_unavailable', 'unclear', 'other')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 hour',
  check ((purpose = 'purchase') = (order_id is not null)),
  check (purpose <> 'deposit' or method = 'card')
);
alter table public.payment_sessions enable row level security;
revoke all on public.payment_sessions from public, anon, authenticated;
grant select on public.payment_sessions to authenticated;
grant all on public.payment_sessions to service_role;
create policy payment_sessions_read_own on public.payment_sessions for select to authenticated
  using (user_id = (select auth.uid()) or exists (
    select 1 from public.orders o where o.id = order_id and o.seller_id = (select auth.uid())
  ));
create index payment_sessions_user_idx on public.payment_sessions(user_id, created_at desc);

alter table public.payments
  add column funding_source text not null default 'wallet' check (funding_source in ('wallet', 'card')),
  add column payment_session_id uuid references public.payment_sessions(id);
alter table public.payments drop constraint payments_type_check;
alter table public.payments add constraint payments_type_check
  check (type in ('deposit','purchase','sale','refund','cash_out','reversal'));
create unique index payments_operation_entry on public.payments(payment_session_id, user_id, type);
alter table public.orders add column pickup_reference text not null default ''
  check (char_length(pickup_reference) <= 200);

create function public.payment_reserve(
  p_id uuid, p_user uuid, p_method text, p_listing uuid default null,
  p_pickup timestamptz default null, p_details text default null, p_amount integer default null
) returns public.payment_sessions language plpgsql set search_path = '' as $$
declare
  op public.payment_sessions;
  listing public.listings;
  purchase public.orders;
  available bigint;
  budget integer;
begin
  -- Every wallet debit takes the same user lock, preventing concurrent overspending.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  select * into op from public.payment_sessions where id = p_id;
  if found then
    if op.user_id <> p_user or op.method <> p_method then raise exception 'Invalid payment request'; end if;
    if op.order_id is not null then
      select * into purchase from public.orders where id = op.order_id;
      if purchase.listing_id is distinct from p_listing or purchase.pickup_at is distinct from p_pickup
        or purchase.order_details is distinct from trim(p_details) then raise exception 'Payment request changed'; end if;
    elsif p_listing is not null or op.amount_in_cents is distinct from p_amount then
      raise exception 'Payment request changed';
    end if;
    return op;
  end if;
  if p_method not in ('card', 'wallet') or p_method is null then raise exception 'Invalid payment method'; end if;
  if (select count(*) from public.payment_sessions where user_id = p_user and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'Too many payment attempts. Try again later.';
  end if;
  if p_listing is null then
    if p_method <> 'card' or p_amount is null or p_amount < 500 or p_amount > 10000 then
      raise exception 'Deposits must be between $5 and $100';
    end if;
    insert into public.payment_sessions(id, user_id, purpose, method, amount_in_cents)
      values (p_id, p_user, 'deposit', 'card', p_amount) returning * into op;
    insert into public.payments(user_id, type, amount_in_cents, payment_session_id)
      values(p_user, 'deposit', p_amount, op.id);
    return op;
  end if;

  select * into strict listing from public.listings where id = p_listing for update;
  if listing.seller_id = p_user then raise exception 'You cannot buy your own listing'; end if;
  if listing.status <> 'available' then raise exception 'This listing is no longer available'; end if;
  if p_pickup is null or p_pickup < now() + interval '30 minutes'
    or p_pickup < listing.available_from or p_pickup + interval '15 minutes' > listing.available_until
    or mod(extract(epoch from p_pickup)::numeric, 900) <> 0 then raise exception 'Choose an available pickup time'; end if;
  -- Leave room before the usual card authorization expiry; Stripe remains authoritative.
  if p_method = 'card' and p_pickup > now() + interval '4 days' then
    raise exception 'Card checkout is available within four days of pickup';
  end if;
  if p_details is null or char_length(trim(p_details)) not between 1 and 300 then raise exception 'Enter your order details'; end if;
  budget := listing.swipe_count * case when extract(hour from p_pickup at time zone 'America/New_York') < 11 then 775 else 1070 end;
  if p_method = 'wallet' then
    select coalesce(sum(case
      when type in ('deposit','sale','refund') and status = 'succeeded' then amount_in_cents
      when type in ('purchase','cash_out','reversal') and status in ('pending','succeeded') then -amount_in_cents
      else 0 end), 0) into available from public.payments where user_id = p_user and funding_source = 'wallet';
    if available < listing.total_price_in_cents then raise exception 'Not enough wallet funds'; end if;
  end if;
  insert into public.orders(listing_id,buyer_id,pickup_at,order_details,budget_in_cents,status)
    values(p_listing,p_user,p_pickup,trim(p_details),budget,
      case when p_method = 'wallet' then 'awaiting_seller' else 'payment_pending' end) returning * into purchase;
  update public.listings set status = 'sold_out' where id = p_listing;
  insert into public.payment_sessions(id,user_id,order_id,purpose,method,amount_in_cents,status)
    values(p_id,p_user,purchase.id,'purchase',p_method,purchase.total_in_cents,
      case when p_method = 'wallet' then 'authorized' else 'pending' end) returning * into op;
  insert into public.payments(user_id,order_id,type,amount_in_cents,funding_source,payment_session_id)
    values(p_user,purchase.id,'purchase',op.amount_in_cents,p_method,op.id);
  if p_method = 'wallet' then
    insert into public.payments(user_id,order_id,type,amount_in_cents,payment_session_id)
      values(purchase.seller_id,purchase.id,'sale',op.amount_in_cents,op.id);
  end if;
  return op;
end;
$$;

create function public.payment_bind_checkout(p_id uuid, p_checkout text)
returns void language plpgsql set search_path = '' as $$
declare op public.payment_sessions;
begin
  select * into strict op from public.payment_sessions where id = p_id for update;
  if op.checkout_id is not null and op.checkout_id <> p_checkout then raise exception 'Checkout mismatch'; end if;
  update public.payment_sessions set checkout_id = p_checkout where id = p_id;
end;
$$;

-- Only the trusted backend calls this, after retrieving/validating Stripe state.
create function public.payment_sync(p_id uuid, p_intent text, p_state text, p_amount integer, p_currency text)
returns void language plpgsql set search_path = '' as $$
declare op public.payment_sessions; purchase public.orders;
begin
  select * into strict op from public.payment_sessions where id = p_id for update;
  if op.amount_in_cents <> p_amount or p_currency <> 'usd'
    or (op.intent_id is not null and op.intent_id is distinct from p_intent) then raise exception 'Payment mismatch'; end if;
  if op.method = 'card' and p_intent is null and p_state <> 'cancelled' then raise exception 'Missing payment intent'; end if;
  if p_intent is not null then update public.payment_sessions set intent_id = p_intent where id = op.id; end if;
  if op.order_id is not null then select * into strict purchase from public.orders where id = op.order_id for update; end if;
  if p_state = 'authorized' and op.status = 'pending' and op.purpose = 'purchase' then
    if purchase.pickup_at <= now() then
      -- Checkout can stay open while the selected pickup time passes.
      -- Record cancellation before asking Stripe to release the late authorization.
      update public.payment_sessions set status = 'cancelling' where id = op.id;
      return;
    end if;
    update public.payment_sessions set status = 'authorized' where id = op.id;
    update public.orders set status = 'awaiting_seller' where id = op.order_id;
    insert into public.payments(user_id,order_id,type,amount_in_cents,payment_session_id)
      values(purchase.seller_id,purchase.id,'sale',op.amount_in_cents,op.id) on conflict do nothing;
  elsif p_state = 'succeeded' and op.status <> 'succeeded' then
    if not ((op.purpose = 'deposit' and op.status in ('pending','cancelling')) or
      (op.purpose = 'purchase' and op.status = 'capturing')) then raise exception 'Unexpected capture state'; end if;
    update public.payment_sessions set status = 'succeeded' where id = op.id;
    update public.payments set status = 'succeeded' where payment_session_id = op.id;
    if op.order_id is not null then update public.orders set status = 'completed' where id = op.order_id; end if;
  elsif p_state = 'cancelled' and op.status not in ('succeeded','cancelled') then
    update public.payment_sessions set status = 'cancelled' where id = op.id;
    update public.payments set status = 'failed' where payment_session_id = op.id;
    if op.order_id is not null then
      update public.orders set status = case when op.decline_reason is null then 'cancelled' else 'declined' end,
        decline_reason = op.decline_reason where id = op.order_id;
      update public.listings set status = case when available_until > now() then 'available' else 'expired' end
        where id = purchase.listing_id and status = 'sold_out';
    end if;
  end if;
end;
$$;

create function public.payment_order_action(p_user uuid,p_order uuid,p_action text,p_note text default '',p_reason text default null)
returns public.payment_sessions language plpgsql set search_path = '' as $$
declare op public.payment_sessions; purchase public.orders;
begin
  select * into strict op from public.payment_sessions where order_id = p_order for update;
  select * into strict purchase from public.orders where id = p_order for update;
  if p_user not in (purchase.buyer_id,purchase.seller_id) then raise exception 'Order not found'; end if;
  if p_action = 'accept' then
    if p_user <> purchase.seller_id or purchase.status not in ('awaiting_seller','confirmed') or op.status <> 'authorized' then
      raise exception 'This order cannot be accepted'; end if;
    if purchase.status = 'awaiting_seller' and purchase.pickup_at <= now() then
      raise exception 'The pickup time has passed. Cancel this order to release payment.';
    end if;
    update public.orders set status = 'confirmed' where id = p_order;
  elsif p_action = 'pickup' then
    if p_user <> purchase.seller_id or purchase.status <> 'confirmed' or op.status <> 'authorized'
      or char_length(trim(p_note)) not between 1 and 200 then raise exception 'Enter the pickup name and order number'; end if;
    update public.orders set pickup_reference = trim(p_note) where id = p_order;
  elsif p_action = 'complete' then
    if p_user <> purchase.buyer_id then raise exception 'Only the buyer can confirm pickup'; end if;
    if op.status in ('capturing','succeeded') then return op; end if;
    if purchase.status <> 'confirmed' or op.status <> 'authorized' or purchase.pickup_reference = '' or now() < purchase.pickup_at then
      raise exception 'Confirm pickup after the seller supplies the pickup details at your pickup time'; end if;
    update public.payment_sessions set status = 'capturing' where id = op.id returning * into op;
    if op.method = 'wallet' then
      perform public.payment_sync(op.id,null,'succeeded',op.amount_in_cents,'usd');
      select * into op from public.payment_sessions where id = op.id;
    end if;
  elsif p_action in ('cancel','decline') then
    if p_action = 'decline' and (p_user <> purchase.seller_id or p_reason is null
      or p_reason not in ('over_budget','item_unavailable','unclear','other')) then raise exception 'Choose a decline reason'; end if;
    if op.status in ('cancelling','cancelled') then return op; end if;
    if op.status not in ('pending','authorized') then raise exception 'This payment cannot be cancelled'; end if;
    if p_user = purchase.buyer_id and purchase.status not in ('payment_pending','awaiting_seller') then
      raise exception 'Report a problem with an accepted order instead'; end if;
    if char_length(p_note) > 200 then raise exception 'Note is too long'; end if;
    update public.payment_sessions set status = 'cancelling', decline_reason = case when p_action = 'decline' then p_reason else null end
      where id = op.id returning * into op;
    update public.orders set decline_note = p_note where id = p_order;
    if op.method = 'wallet' then
      perform public.payment_sync(op.id,null,'cancelled',op.amount_in_cents,'usd');
      select * into op from public.payment_sessions where id = op.id;
    end if;
  elsif p_action = 'report' then
    if p_user <> purchase.buyer_id or purchase.status <> 'confirmed' or op.status <> 'authorized' then
      raise exception 'This order cannot be reported'; end if;
    update public.orders set status = 'reported' where id = p_order;
  else raise exception 'Unknown order action';
  end if;
  return op;
end;
$$;

revoke execute on function public.payment_reserve(uuid,uuid,text,uuid,timestamptz,text,integer),
  public.payment_bind_checkout(uuid,text),public.payment_sync(uuid,text,text,integer,text),
  public.payment_order_action(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.payment_reserve(uuid,uuid,text,uuid,timestamptz,text,integer),
  public.payment_bind_checkout(uuid,text),public.payment_sync(uuid,text,text,integer,text),
  public.payment_order_action(uuid,uuid,text,text,text) to service_role;

create function public.payment_cancel_request(p_id uuid,p_user uuid)
returns public.payment_sessions language plpgsql set search_path = '' as $$
declare op public.payment_sessions;
begin
  select * into strict op from public.payment_sessions where id = p_id for update;
  if op.user_id <> p_user then raise exception 'Payment not found'; end if;
  if op.order_id is not null then return public.payment_order_action(p_user,op.order_id,'cancel'); end if;
  if op.status in ('cancelling','cancelled') then return op; end if;
  if op.status <> 'pending' then raise exception 'This payment cannot be cancelled'; end if;
  update public.payment_sessions set status = 'cancelling' where id = p_id returning * into op;
  return op;
end;
$$;
revoke execute on function public.payment_cancel_request(uuid,uuid) from public,anon,authenticated;
grant execute on function public.payment_cancel_request(uuid,uuid) to service_role;

-- Cumulative refunded amount makes partial, duplicate, and out-of-order refunds safe.
create function public.payment_refund(p_id uuid,p_intent text,p_refunded integer)
returns void language plpgsql set search_path = '' as $$
declare op public.payment_sessions; seller uuid;
begin
  select * into strict op from public.payment_sessions where id = p_id for update;
  if op.method <> 'card' or op.status <> 'succeeded' or op.intent_id is distinct from p_intent
    or p_refunded is null or p_refunded < 0 or p_refunded > op.amount_in_cents then raise exception 'Invalid refund'; end if;
  if p_refunded <= op.refunded_in_cents then return; end if;
  update public.payment_sessions set refunded_in_cents = p_refunded where id = op.id;
  if op.purpose = 'deposit' then
    insert into public.payments(user_id,type,amount_in_cents,status,payment_session_id)
      values(op.user_id,'reversal',p_refunded,'succeeded',op.id)
      on conflict (payment_session_id,user_id,type) do update set amount_in_cents = excluded.amount_in_cents;
  else
    select seller_id into strict seller from public.orders where id = op.order_id;
    insert into public.payments(user_id,order_id,type,amount_in_cents,status,funding_source,payment_session_id)
      values(op.user_id,op.order_id,'refund',p_refunded,'succeeded','card',op.id)
      on conflict (payment_session_id,user_id,type) do update set amount_in_cents = excluded.amount_in_cents;
    insert into public.payments(user_id,order_id,type,amount_in_cents,status,payment_session_id)
      values(seller,op.order_id,'reversal',p_refunded,'succeeded',op.id)
      on conflict (payment_session_id,user_id,type) do update set amount_in_cents = excluded.amount_in_cents;
  end if;
end;
$$;
revoke execute on function public.payment_refund(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.payment_refund(uuid,text,integer) to service_role;

commit;
