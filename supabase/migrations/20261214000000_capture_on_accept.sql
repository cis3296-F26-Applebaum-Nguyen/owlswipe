-- Payment goes through when the seller accepts, not when the buyer confirms pickup.
--
-- New flow:
--   1. The buyer places an order. Their card is authorized (or wallet funds reserved).
--   2. The seller accepts. The payment is captured right away and the seller is credited.
--   3. The buyer picks up the food. Nothing else to do. A no-show is on the buyer.
--
-- Changes:
--   * 'accept' now starts the capture. Retrying 'accept' while the capture is in progress
--     is safe, so a timed-out request can be resumed.
--   * The buyer's 'complete' (confirm pickup and pay) and 'report' actions are gone.
--   * A captured purchase stays 'confirmed' instead of becoming 'completed', so the chat
--     stays open for the seller to send the GrubHub order number.
--   * Paid orders can't be cancelled from the app anymore. (Use a Stripe refund.)
--
-- Run once, after 20261205000000_stripe_order_chat_bridge.sql.
begin;

create or replace function public.payment_sync(p_id uuid, p_intent text, p_state text, p_amount integer, p_currency text)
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
    -- The order stays 'confirmed' (accepted) so the buyer and seller can still chat.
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

create or replace function public.payment_order_action(
  p_user uuid,
  p_order uuid,
  p_action text,
  p_note text default '',
  p_reason text default null
) returns public.payment_sessions language plpgsql set search_path = '' as $$
declare
  op public.payment_sessions;
  purchase public.orders;
begin
  select * into strict op from public.payment_sessions where order_id = p_order for update;
  select * into strict purchase from public.orders where id = p_order for update;
  if p_user not in (purchase.buyer_id, purchase.seller_id) then
    raise exception 'Order not found';
  end if;

  if p_action = 'accept' then
    if p_user <> purchase.seller_id then
      raise exception 'This order cannot be accepted';
    end if;
    -- Already accepted: a retry just resumes the capture.
    if purchase.status = 'confirmed' and op.status in ('capturing', 'succeeded') then
      return op;
    end if;
    if purchase.status <> 'awaiting_seller' or op.status <> 'authorized' then
      raise exception 'This order cannot be accepted';
    end if;
    if purchase.pickup_at <= now() then
      raise exception 'The pickup time has passed. Cancel this order to release payment.';
    end if;
    update public.orders set status = 'confirmed' where id = p_order;
    -- The app captures the card payment next. Wallet payments settle right here.
    update public.payment_sessions set status = 'capturing' where id = op.id returning * into op;
    if op.method = 'wallet' then
      perform public.payment_sync(op.id, null, 'succeeded', op.amount_in_cents, 'usd');
      select * into op from public.payment_sessions where id = op.id;
    end if;

  elsif p_action = 'pickup' then
    if p_user <> purchase.seller_id or purchase.status <> 'confirmed'
      or char_length(trim(p_note)) not between 1 and 200 then
      raise exception 'Enter the pickup name and order number';
    end if;
    update public.orders set pickup_reference = trim(p_note) where id = p_order;

  elsif p_action in ('cancel', 'decline') then
    if p_action = 'decline' and (p_user <> purchase.seller_id or p_reason is null
      or p_reason not in ('over_budget', 'item_unavailable', 'unclear', 'other')) then
      raise exception 'Choose a decline reason';
    end if;
    if p_user = purchase.seller_id and purchase.status = 'payment_pending' then
      raise exception 'Wait for the buyer to finish or cancel checkout';
    end if;
    if op.status in ('cancelling', 'cancelled') then
      return op;
    end if;
    if op.status not in ('pending', 'authorized') then
      raise exception 'This payment cannot be cancelled';
    end if;
    if p_user = purchase.buyer_id and purchase.status not in ('payment_pending', 'awaiting_seller') then
      raise exception 'This payment cannot be cancelled';
    end if;
    if char_length(p_note) > 200 then
      raise exception 'Note is too long';
    end if;
    update public.payment_sessions
      set status = 'cancelling',
          decline_reason = case when p_action = 'decline' then p_reason else null end
      where id = op.id returning * into op;
    update public.orders set decline_note = p_note where id = p_order;
    if op.method = 'wallet' then
      perform public.payment_sync(op.id, null, 'cancelled', op.amount_in_cents, 'usd');
      select * into op from public.payment_sessions where id = op.id;
    end if;

  else
    raise exception 'Unknown order action';
  end if;

  return op;
end;
$$;

revoke execute on function public.payment_sync(uuid, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.payment_sync(uuid, text, text, integer, text) to service_role;
revoke execute on function public.payment_order_action(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.payment_order_action(uuid, uuid, text, text, text) to service_role;

commit;
