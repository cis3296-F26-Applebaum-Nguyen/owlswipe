import "server-only";

import type { ChatMessage, PickupDetails } from "@/lib/orders";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Messages are read in the browser with the user's own session (row level security only
// returns chats they're part of) and arrive live through Supabase Realtime. Sending goes
// through these functions with the admin client, after the server action checks the user.
// The database trigger also checks that the sender is the order's buyer or seller and that
// the order is accepted (see supabase/migrations/20261204000000_order_chat.sql).

const MESSAGE_COLUMNS = "id, order_id, sender_id, body, kind, created_at";

type MessageRow = {
  id: string;
  order_id: string;
  sender_id: string;
  body: string;
  kind: ChatMessage["kind"];
  created_at: string;
};

export function messageFromRow(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    orderId: row.order_id,
    senderId: row.sender_id,
    body: row.body,
    kind: row.kind,
    createdAt: row.created_at,
  };
}

export type ChatResult<T> = { ok: true; value: T } | { ok: false; reason: "closed" | "failed" };

export async function insertMessage(
  senderId: string,
  orderId: string,
  body: string,
  kind: ChatMessage["kind"] = "text",
): Promise<ChatResult<ChatMessage>> {
  const { data, error } = await createAdminClient()
    .from("order_messages")
    .insert({ order_id: orderId, sender_id: senderId, body, kind })
    .select(MESSAGE_COLUMNS)
    .single();

  if (error) {
    // 23514: not this order's buyer or seller, or the order isn't accepted (chat closed).
    // 23503: the order doesn't exist.
    if (error.code === "23514" || error.code === "23503") return { ok: false, reason: "closed" };
    console.error(`Couldn't send the message: ${error.message}`);
    return { ok: false, reason: "failed" };
  }
  return { ok: true, value: messageFromRow(data as MessageRow) };
}

/**
 * The seller saves the GrubHub order number and name on the order, then posts them in the
 * chat so the buyer gets them live. Only the order's seller can, while it's accepted.
 */
export async function savePickupDetails(
  sellerId: string,
  orderId: string,
  details: PickupDetails,
): Promise<ChatResult<ChatMessage>> {
  const { data, error } = await createAdminClient()
    .from("orders")
    .update({ grubhub_order_number: details.orderNumber, pickup_name: details.name })
    .eq("id", orderId)
    .eq("seller_id", sellerId)
    .eq("status", "confirmed")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error(`Couldn't save the order details: ${error.message}`);
    return { ok: false, reason: "failed" };
  }
  if (!data) return { ok: false, reason: "closed" };

  return insertMessage(
    sellerId,
    orderId,
    `GrubHub order #${details.orderNumber}, under the name ${details.name}.`,
    "order_details",
  );
}

/** One conversation in the header's chat list. */
export type ChatSummary = {
  orderId: string;
  role: "sold" | "bought";
  restaurantSlug: string;
  pickupAt: string;
  /** Accepted orders can still be messaged; finished ones are read-only. */
  canSend: boolean;
  lastMessage?: { body: string; fromMe: boolean; createdAt: string };
};

// Orders that have (or had) a chat: the seller accepted them at some point.
const CHAT_STATUSES = ["confirmed", "completed", "cancelled", "reported"];
const MAX_CHATS = 20;

/**
 * The signed-in user's chats for the header menu: open ones first, then finished ones, each
 * with its latest message. Reads use the user's own session, so row level security only
 * returns their orders and messages.
 */
export async function getMyChats(userId: string): Promise<ChatSummary[]> {
  const supabase = await createClient();
  const { data: orders, error } = await supabase
    .from("orders")
    .select("id, buyer_id, seller_id, restaurant_slug, pickup_at, status, created_at")
    .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
    .in("status", CHAT_STATUSES)
    .order("created_at", { ascending: false })
    .limit(MAX_CHATS);
  if (error) throw new Error(`Couldn't load chats: ${error.message}`);
  if (!orders || orders.length === 0) return [];

  // Newest first, so the first message seen for each order is its latest one.
  const { data: messages, error: messageError } = await supabase
    .from("order_messages")
    .select("order_id, sender_id, body, created_at")
    .in("order_id", orders.map((order) => order.id))
    .order("created_at", { ascending: false })
    .limit(500);
  if (messageError) throw new Error(`Couldn't load chats: ${messageError.message}`);

  const latest = new Map<string, { body: string; fromMe: boolean; createdAt: string }>();
  for (const message of messages ?? []) {
    if (!latest.has(message.order_id)) {
      latest.set(message.order_id, {
        body: message.body,
        fromMe: message.sender_id === userId,
        createdAt: message.created_at,
      });
    }
  }

  const chats: ChatSummary[] = orders.map((order) => ({
    orderId: order.id,
    role: order.seller_id === userId ? "sold" : "bought",
    restaurantSlug: order.restaurant_slug,
    pickupAt: order.pickup_at,
    canSend: order.status === "confirmed",
    lastMessage: latest.get(order.id),
  }));
  // Open chats first; within each group, the most recent activity first.
  const activity = (chat: ChatSummary) => chat.lastMessage?.createdAt ?? "";
  return chats.sort((a, b) => Number(b.canSend) - Number(a.canSend) || activity(b).localeCompare(activity(a)));
}
