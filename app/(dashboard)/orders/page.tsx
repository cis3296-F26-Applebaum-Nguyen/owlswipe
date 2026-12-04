import type { Metadata } from "next";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { getOrdersForCurrentUser } from "@/lib/data/orders";
import { getRestaurant } from "@/lib/restaurants";
import { formatPickupSlot } from "@/lib/marketplace";
import { OrderCard } from "@/components/orders/order-card";
import { OrdersJumpNav } from "@/components/orders/orders-jump-nav";
import { PastOrdersSection } from "@/components/orders/past-orders-section";
export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage() {
  const [orders, userId] = await Promise.all([getOrdersForCurrentUser(), getCurrentUserId()]);
  const now = new Date();
  const terminal = new Set(["completed", "declined", "cancelled"]);
  const active = orders.filter((order) => !terminal.has(order.status));
  const incoming = active.filter((order) => order.sellerId === userId);
  const mine = active.filter((order) => order.buyerId === userId);
  const name = (slug: string) => getRestaurant(slug)?.name ?? slug;
  const pastOrders = orders.filter((order) => terminal.has(order.status)).map((request) => ({
    request, restaurantName: name(request.restaurantSlug), pickupLabel: formatPickupSlot(new Date(request.pickupAt), now),
  }));
  return <div className="space-y-10">
    <div className="space-y-2"><h1 className="text-4xl font-extrabold tracking-[-0.035em]">Orders</h1><p className="text-sm text-muted-foreground">Test payments only. Refresh to see payment and order updates.</p></div>
    <OrdersJumpNav />
    <section id="requests-to-accept" className="scroll-mt-24 space-y-4">
      <h2 className="text-xl font-semibold">Your sales and requests</h2>
      <p className="text-sm text-muted-foreground">Review the food budget, accept the order, and share its pickup details.</p>
      {incoming.length ? <ul className="grid gap-3">{incoming.map((request) => <OrderCard key={request.id} request={request} seller restaurantName={name(request.restaurantSlug)} pickupLabel={formatPickupSlot(new Date(request.pickupAt), now)} />)}</ul> : <p className="rounded-xl border border-dashed border-input p-6 text-sm text-muted-foreground">No active sales right now.</p>}
    </section>
    <section id="your-purchases" className="scroll-mt-24 space-y-4">
      <h2 className="text-xl font-semibold">Your purchases</h2>
      {mine.length ? <ul className="grid gap-3">{mine.map((request) => <OrderCard key={request.id} request={request} seller={false} restaurantName={name(request.restaurantSlug)} pickupLabel={formatPickupSlot(new Date(request.pickupAt), now)} />)}</ul> : <p className="rounded-xl border border-dashed border-input p-6 text-sm text-muted-foreground">No active purchases right now.</p>}
    </section>
    <PastOrdersSection orders={pastOrders} />
  </div>;
}
