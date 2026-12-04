import "server-only";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { type DeclineReason, isDeclineReason, type OrderRequest, type OrderStatus } from "@/lib/orders";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const ORDER_COLUMNS =
  "id, listing_id, buyer_id, seller_id, restaurant_slug, swipe_count, total_in_cents, pickup_at, order_details, budget_in_cents, status, decline_reason, decline_note, grubhub_order_number, pickup_name, created_at";

type OrderRow = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  restaurant_slug: string;
  swipe_count: number;
  total_in_cents: number;
  pickup_at: string;
  order_details: string;
  budget_in_cents: number;
  status: OrderStatus;
  decline_reason: string | null;
  decline_note: string;
  grubhub_order_number: string | null;
  pickup_name: string | null;
  created_at: string;
};

function orderFromRow(row: OrderRow, buyerName = ""): OrderRequest {
  return {
    id: row.id,
    listingId: row.listing_id,
    buyerId: row.buyer_id,
    sellerId: row.seller_id,
    restaurantSlug: row.restaurant_slug,
    swipeCount: row.swipe_count,
    totalPriceInCents: row.total_in_cents,
    pickupAt: row.pickup_at,
    orderDetails: row.order_details,
    budgetInCents: row.budget_in_cents,
    buyerName,
    status: row.status,
    declineReason: isDeclineReason(row.decline_reason) ? row.decline_reason : undefined,
    declineNote: row.decline_note || undefined,
    pickupDetails:
      row.grubhub_order_number && row.pickup_name
        ? { orderNumber: row.grubhub_order_number, name: row.pickup_name }
        : undefined,
    createdAt: row.created_at,
  };
}

/**
 * Every order the signed-in user bought or sold, newest first. Reads use their own session,
 * so row level security only returns orders they're part of.
 */
export async function getMyOrders(): Promise<{ userId: string | null; orders: OrderRequest[] }> {
  const userId = await getCurrentUserId();
  if (!userId) return { userId: null, orders: [] };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_COLUMNS)
    .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Couldn't load orders: ${error.message}`);
  const rows = data as OrderRow[];

  // Sellers see who bought their swipes. Profiles are private under row level security,
  // so only the display names of this user's own buyers are read, with the admin client.
  const buyerIds = [...new Set(rows.filter((row) => row.seller_id === userId).map((row) => row.buyer_id))];
  const names = new Map<string, string>();
  if (buyerIds.length > 0) {
    const { data: profiles, error: profileError } = await createAdminClient()
      .from("profiles")
      .select("id, display_name")
      .in("id", buyerIds);
    // Names are a nice-to-have; the orders still show without them.
    if (profileError) console.error(`Couldn't load buyer names: ${profileError.message}`);
    for (const profile of profiles ?? []) names.set(profile.id, profile.display_name);
  }

  return { userId, orders: rows.map((row) => orderFromRow(row, names.get(row.buyer_id))) };
}

export type PlaceOrderResult =
  | { ok: true; orderId: string }
  | { ok: false; reason: "taken" | "unavailable" | "failed" };

/**
 * Saves an order the buyer has already been checked for (signed in, not the seller, slot and
 * order text valid, budget worked out on the server). Signed-in users can't write orders
 * under row level security, so this uses the admin client. The database trigger copies the
 * bundle (seller, restaurant, swipes, price) from the listing and rejects listings that are
 * no longer available, and a unique index stops two active orders on one listing.
 */
export async function insertOrder(order: {
  listingId: string;
  buyerId: string;
  pickupAt: string;
  orderDetails: string;
  budgetInCents: number;
}): Promise<PlaceOrderResult> {
  const admin = createAdminClient();
  // TODO(stripe): Start as "payment_pending" and move to "awaiting_seller" once the payment
  // hold succeeds. Until Stripe is set up, no money moves and the order goes to the seller.
  const { data, error } = await admin
    .from("orders")
    .insert({
      listing_id: order.listingId,
      buyer_id: order.buyerId,
      pickup_at: order.pickupAt,
      order_details: order.orderDetails,
      budget_in_cents: order.budgetInCents,
      status: "awaiting_seller",
    })
    .select("id")
    .single();

  if (error) {
    // 23505: someone else already has an active order on this listing.
    if (error.code === "23505") return { ok: false, reason: "taken" };
    // 23514: the trigger found the listing sold, cancelled or the slot outside its window.
    if (error.code === "23514") return { ok: false, reason: "unavailable" };
    console.error(`Couldn't save the order: ${error.message}`);
    return { ok: false, reason: "failed" };
  }

  // Take the bundle off the marketplace while the order is active. If this fails, the
  // listing still shows, but the unique index keeps anyone else from buying it.
  const { error: listingError } = await admin
    .from("listings")
    .update({ status: "sold_out" })
    .eq("id", order.listingId)
    .eq("status", "available");
  if (listingError) console.error(`Couldn't mark the listing sold: ${listingError.message}`);

  return { ok: true, orderId: data.id };
}

export type RespondResult = { ok: true } | { ok: false; reason: "not_found" | "failed" };

/**
 * The seller accepts or declines an order that is waiting for them. The filters make sure
 * only the order's own seller can change it, and only while it's still waiting.
 */
export async function respondToOrder(
  sellerId: string,
  orderId: string,
  response: { accept: true } | { accept: false; reason: DeclineReason; note: string },
): Promise<RespondResult> {
  const admin = createAdminClient();
  const changes = response.accept
    ? { status: "confirmed" }
    : { status: "declined", decline_reason: response.reason, decline_note: response.note };

  const { data, error } = await admin
    .from("orders")
    .update(changes)
    .eq("id", orderId)
    .eq("seller_id", sellerId)
    .eq("status", "awaiting_seller")
    .select("listing_id")
    .maybeSingle();

  if (error) {
    console.error(`Couldn't update the order: ${error.message}`);
    return { ok: false, reason: "failed" };
  }
  if (!data) return { ok: false, reason: "not_found" };

  if (!response.accept) {
    // TODO(stripe): Release the buyer's payment hold here.
    // Put the bundle back on the marketplace if its window isn't over yet.
    const { error: listingError } = await admin
      .from("listings")
      .update({ status: "available" })
      .eq("id", data.listing_id)
      .eq("status", "sold_out")
      .gt("available_until", new Date().toISOString());
    if (listingError) console.error(`Couldn't relist after decline: ${listingError.message}`);
  }

  return { ok: true };
}
