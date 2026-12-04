import { CircleCheck, Clock } from "lucide-react";
import type { Metadata } from "next";

import { IncomingRequestCard } from "@/components/orders/incoming-request-card";
import { type PastOrderEntry, PastOrdersSection } from "@/components/orders/past-orders-section";
import { formatPickupSlot } from "@/lib/marketplace";
import { getMyOrders } from "@/lib/data/orders";
import { declineReasonLabel, groupOrders, orderStatusStyles } from "@/lib/orders";
import { getRestaurant } from "@/lib/restaurants";
import { cn, formatCents } from "@/lib/utils";
import { OrdersJumpNav } from "@/components/orders/orders-jump-nav";

export const metadata: Metadata = {
  title: "Orders",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function OrdersPage({ searchParams }: Props) {
  // The proxy sends signed-out visitors to /login, so there's always a user here.
  const [{ userId, orders }, query] = await Promise.all([getMyOrders(), searchParams]);
  const { selling: incoming, buying: mine, pastPurchases } = groupOrders(orders, userId ?? "");
  const justPlaced = query.placed === "1";
  const now = new Date();
  const restaurantName = (slug: string) => getRestaurant(slug)?.name ?? slug;

  const pastOrders: PastOrderEntry[] = pastPurchases.map((request) => ({
    pickupLabel: formatPickupSlot(new Date(request.pickupAt), now),
    request,
    restaurantName: restaurantName(request.restaurantSlug),
  }));

  return (
    <div className="space-y-10">
      <h1 className="text-4xl font-extrabold tracking-[-0.035em]">Orders</h1>
      <OrdersJumpNav />
      {justPlaced ? (
        <p
          className="flex items-start gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-400/30"
          role="status"
        >
          <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Order sent to the seller. You&apos;ll see here when they accept it. (Payments aren&apos;t connected yet, so
          nothing was charged.)
        </p>
      ) : null}
      <section className="scroll-mt-6 space-y-4" id="requests-to-accept">
        <div>
          <h2 className="text-xl font-semibold">Requests to accept</h2>
          <p className="text-sm text-muted-foreground">
            Orders on your listings. Check each one fits the budget, then accept or decline.
          </p>
        </div>
        {incoming.length === 0 ? (
          <p className="rounded-xl border border-dashed border-input p-6 text-center text-sm text-muted-foreground">
            No requests right now.
          </p>
        ) : (
          <ul className="grid gap-3">
            {incoming.map((request) => (
              <IncomingRequestCard
                key={request.id}
                pickupLabel={formatPickupSlot(new Date(request.pickupAt), now)}
                request={request}
                restaurantName={restaurantName(request.restaurantSlug)}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="scroll-mt-6 space-y-4" id="your-purchases">
        <h2 className="text-xl font-semibold">Your purchases</h2>
        {mine.length === 0 ? (
          <p className="rounded-xl border border-dashed border-input p-6 text-center text-sm text-muted-foreground">
            Nothing in progress. Swipes you buy show up here.
          </p>
        ) : null}
        <ul className="grid gap-3">
          {mine.map((request) => {
            const status = orderStatusStyles[request.status];
            return (
              <li className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-border" key={request.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {restaurantName(request.restaurantSlug)} · {formatCents(request.totalPriceInCents)}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Clock aria-hidden="true" className="size-3.5" />
                      {formatPickupSlot(new Date(request.pickupAt), now)}
                    </p>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold ring-1", status.className)}>
                    {status.label}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm">
                  {request.orderDetails}
                </p>
                {request.status === "declined" ? (
                  <div className="rounded-md bg-rose-50 dark:bg-rose-400/10 p-3 text-sm text-rose-900 dark:text-rose-100 ring-1 ring-rose-200 dark:ring-rose-400/30">
                    <p className="font-medium">
                      {request.declineReason ? declineReasonLabel(request.declineReason) : "Declined by the seller"}
                    </p>
                    {request.declineNote ? <p className="mt-1 text-rose-800 dark:text-rose-200">&ldquo;{request.declineNote}&rdquo;</p> : null}
                    <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">Your payment hold was released.</p>
                  </div>
                ) : request.status === "confirmed" ? (
                  <p className="text-xs text-muted-foreground">
                    The seller will send the GrubHub order number and name at your pickup time.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">The seller will check your order and accept or decline it.</p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <PastOrdersSection orders={pastOrders} />
      
    </div>
  );
}
