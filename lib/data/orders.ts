import "server-only";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { isDeclineReason, type OrderRequest, type OrderStatus } from "@/lib/orders";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const ORDER_COLUMNS =
  "id, listing_id, buyer_id, seller_id, restaurant_slug, swipe_count, total_in_cents, pickup_at, order_details, budget_in_cents, status, decline_reason, decline_note, grubhub_order_number, pickup_name, pickup_reference, created_at, payment_sessions(id, status)";

const PAGE_SIZE = 100;

type PaymentSessionSummary = { id: string; status: string };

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
  pickup_reference: string | null;
  created_at: string;
  payment_sessions: PaymentSessionSummary | PaymentSessionSummary[] | null;
};

function orderFromRow(row: OrderRow, buyerName = ""): OrderRequest {
  const payment = Array.isArray(row.payment_sessions) ? row.payment_sessions[0] : row.payment_sessions;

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
    pickupReference: row.pickup_reference || undefined,
    paymentId: payment?.id,
    paymentStatus: payment?.status,
    createdAt: row.created_at,
  };
}

/**
 * Every order the signed-in user bought or sold, newest first. Reads use their own session,
 * so row level security only returns orders they're part of.
 */
export async function getMyOrders(): Promise<{ userId: string | null; orders: OrderRequest[]; unavailable?: boolean }> {
  const userId = await getCurrentUserId();
  if (!userId) return { userId: null, orders: [] };

  try {
    const supabase = await createClient();
    const rows: OrderRow[] = [];

    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await supabase
        .from("orders")
        .select(ORDER_COLUMNS)
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);
      if (error) throw new Error(`Couldn't load orders: ${error.message}`);
      const page = data as unknown as OrderRow[];
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
    }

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
  } catch (error) {
    console.error(error);
    return { userId, orders: [], unavailable: true };
  }
}
