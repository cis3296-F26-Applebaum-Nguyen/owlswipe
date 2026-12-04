import "server-only";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import type { DeclineReason, OrderRequest } from "@/lib/orders";
import type { OrderStatus } from "@/src/server/modules/orders";

type Row = {
  id: string; buyer_id: string; seller_id: string; restaurant_slug: string; swipe_count: number;
  total_in_cents: number; pickup_at: string; order_details: string; budget_in_cents: number;
  status: OrderStatus; decline_reason: DeclineReason | null; decline_note: string; pickup_reference: string;
  payment_sessions: { id: string; status: string } | null;
};

export async function getOrdersForCurrentUser(): Promise<OrderRequest[]> {
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const supabase = await createClient();
  const orders: OrderRequest[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await supabase.from("orders")
      .select("id,buyer_id,seller_id,restaurant_slug,swipe_count,total_in_cents,pickup_at,order_details,budget_in_cents,status,decline_reason,decline_note,pickup_reference,payment_sessions(id,status)")
      .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
      .order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + 99);
    if (error) throw new Error("Couldn't load orders. Check that the payment migration has been applied.");
    const rows = data as unknown as Row[];
    orders.push(...rows.map((row): OrderRequest => ({
      id: row.id, buyerId: row.buyer_id, sellerId: row.seller_id, buyerFirstName: "Buyer",
      restaurantSlug: row.restaurant_slug, swipeCount: row.swipe_count, totalPriceInCents: row.total_in_cents,
      pickupAt: row.pickup_at, orderDetails: row.order_details, budgetInCents: row.budget_in_cents,
      status: row.status === "confirmed" ? "accepted" : row.status,
      declineReason: row.decline_reason ?? undefined, declineNote: row.decline_note, pickupReference: row.pickup_reference,
      paymentId: row.payment_sessions?.id, paymentStatus: row.payment_sessions?.status,
    })));
    if (rows.length < 100) break;
  }
  return orders;
}
