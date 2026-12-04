-- A chat for each order, so the seller can send the buyer the GrubHub order number and
-- name, and both can sort out pickup.
--   * order_messages holds the messages. Only the order's buyer and seller can read them.
--     The app writes them with the service role after checking the sender.
--   * The chat opens once the seller accepts the order (status 'confirmed'). Finished
--     orders keep their messages but take no new ones.
--   * orders gets the GrubHub order number and the name on the order. The seller fills
--     them in with a form; they're shown pinned above the chat.
--   * Messages are added to the supabase_realtime publication, so open chats receive new
--     messages live. Realtime only sends a row to users whose select policy allows it.
--
-- Run once, after 20261129120000_login_rules.sql.
begin;

-- Order details from the seller ------------------------------------------------------------

alter table public.orders
  add column grubhub_order_number text
    check (char_length(trim(grubhub_order_number)) between 1 and 40),
  add column pickup_name text
    check (char_length(trim(pickup_name)) between 1 and 40),
  -- Sent together: one without the other is no use to the buyer.
  add constraint orders_pickup_details_check
    check ((grubhub_order_number is null) = (pickup_name is null));

-- Messages ---------------------------------------------------------------------------------

create table public.order_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  sender_id uuid not null references public.profiles (id) on delete restrict,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  -- 'order_details' is the message posted when the seller sends the order number and name.
  kind text not null default 'text' check (kind in ('text', 'order_details')),
  created_at timestamptz not null default now()
);

create index order_messages_order_idx on public.order_messages (order_id, created_at);

-- Only the order's buyer or seller can post, only while the order is accepted, and
-- messages can't be edited afterward.
create function public.check_order_message()
returns trigger language plpgsql set search_path = '' as $$
declare
  ordered public.orders%rowtype;
begin
  if TG_OP = 'UPDATE' then
    raise exception 'Messages cannot be edited' using errcode = '23514';
  end if;

  select * into ordered from public.orders where id = new.order_id;
  if not found then
    raise exception 'Order not found' using errcode = '23503';
  end if;
  if new.sender_id <> all(array[ordered.buyer_id, ordered.seller_id]) then
    raise exception 'Only the buyer and seller can message about an order' using errcode = '23514';
  end if;
  if ordered.status <> 'confirmed' then
    raise exception 'The chat is closed for this order' using errcode = '23514';
  end if;
  if new.kind = 'order_details' and new.sender_id <> ordered.seller_id then
    raise exception 'Only the seller sends the order details' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_order_message() from public, anon, authenticated;
create trigger check_order_message
  before insert or update on public.order_messages
  for each row execute function public.check_order_message();

alter table public.order_messages enable row level security;
revoke all on public.order_messages from public, anon, authenticated;
grant select on public.order_messages to authenticated;
grant all on public.order_messages to service_role;

create policy order_messages_read on public.order_messages for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_id and (select auth.uid()) in (o.buyer_id, o.seller_id)
  ));

-- Live updates in open chats.
alter publication supabase_realtime add table public.order_messages;

commit;
