-- Bridges Stripe payments (20261203000000_stripe_payments.sql) with Order Chat pickup
-- details (20261204000000_order_chat.sql):
--   * Allows buyer pickup confirmation when the seller has provided either the structured
--     grubhub_order_number + pickup_name pair or a legacy pickup_reference.
--   * Prevents sellers from cancelling an order while the buyer's checkout is still in
--     payment_pending.
--
-- Run once after 20261203000000_stripe_payments.sql and 20261204000000_order_chat.sql.
begin;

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
  has_pickup boolean;
begin
  select * into strict op from public.payment_sessions where order_id = p_order for update;
  select * into strict purchase from public.orders where id = p_order for update;
  if p_user not in (purchase.buyer_id, purchase.seller_id) then
    raise exception 'Order not found';
  end if;

  if p_action = 'accept' then
    if p_user <> purchase.seller_id or purchase.status not in ('awaiting_seller', 'confirmed') or op.status <> 'authorized' then
      raise exception 'This order cannot be accepted';
    end if;
    if purchase.status = 'awaiting_seller' and purchase.pickup_at <= now() then
      raise exception 'The pickup time has passed. Cancel this order to release payment.';
    end if;
    update public.orders set status = 'confirmed' where id = p_order;

  elsif p_action = 'pickup' then
    if p_user <> purchase.seller_id or purchase.status <> 'confirmed' or op.status <> 'authorized'
      or char_length(trim(p_note)) not between 1 and 200 then
      raise exception 'Enter the pickup name and order number';
    end if;
    update public.orders set pickup_reference = trim(p_note) where id = p_order;

  elsif p_action = 'complete' then
    if p_user <> purchase.buyer_id then
      raise exception 'Only the buyer can confirm pickup';
    end if;
    if op.status in ('capturing', 'succeeded') then
      return op;
    end if;
    has_pickup := (purchase.grubhub_order_number is not null and purchase.pickup_name is not null)
      or purchase.pickup_reference <> '';
    if purchase.status <> 'confirmed' or op.status <> 'authorized' or not has_pickup or now() < purchase.pickup_at then
      raise exception 'Confirm pickup after the seller supplies the pickup details at your pickup time';
    end if;
    update public.payment_sessions set status = 'capturing' where id = op.id returning * into op;
    if op.method = 'wallet' then
      perform public.payment_sync(op.id, null, 'succeeded', op.amount_in_cents, 'usd');
      select * into op from public.payment_sessions where id = op.id;
    end if;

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
      raise exception 'Report a problem with an accepted order instead';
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

  elsif p_action = 'report' then
    if p_user <> purchase.buyer_id or purchase.status <> 'confirmed' or op.status <> 'authorized' then
      raise exception 'This order cannot be reported';
    end if;
    update public.orders set status = 'reported' where id = p_order;

  else
    raise exception 'Unknown order action';
  end if;

  return op;
end;
$$;

revoke execute on function public.payment_order_action(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.payment_order_action(uuid, uuid, text, text, text) to service_role;

commit;
