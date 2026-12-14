import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import {
  type ActiveListingEntry,
  ActiveListingsSection,
} from "@/components/orders/active-listings-section";
import { IncomingRequestCard } from "@/components/orders/incoming-request-card";
import { OrdersJumpNav } from "@/components/orders/orders-jump-nav";
import { OrdersAutoRefresh } from "@/components/orders/orders-auto-refresh";
import { type PastOrderEntry, PastOrdersSection } from "@/components/orders/past-orders-section";
import { PurchaseCard } from "@/components/orders/purchase-card";
import { getMyActiveListings } from "@/lib/data/listings";
import { getMyOrders } from "@/lib/data/orders";
import { formatPickupSlot, formatPickupWindow } from "@/lib/marketplace";
import { groupOrders, orderRole } from "@/lib/orders";
import { getRestaurant } from "@/lib/restaurants";

export const metadata: Metadata = {
  title: "Orders",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function OrderList({
  id,
  title,
  description,
  empty,
  children,
}: {
  id: string;
  title: string;
  description: string;
  empty: string;
  children: ReactNode[];
}) {
  return (
    <section className="scroll-mt-24 space-y-4" id={id}>
      <div>
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input p-6 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="grid gap-3">{children}</ul>
      )}
    </section>
  );
}

export default async function OrdersPage({ searchParams }: Props) {
  // The proxy sends signed-out visitors to /login, so there's always a user here.
  const [{ userId: signedInId, orders, unavailable }, activeListingsResult, query] = await Promise.all([
    getMyOrders(),
    getMyActiveListings(),
    searchParams,
  ]);
  const userId = signedInId ?? "";
  const { sold, bought, past } = groupOrders(orders, userId);
  const justPlaced = query.placed === "1";
  const now = new Date();
  const restaurantName = (slug: string) => getRestaurant(slug)?.name ?? slug;
  const pickupLabel = (pickupAt: string) => formatPickupSlot(new Date(pickupAt), now);

  const activeListings: ActiveListingEntry[] = activeListingsResult.listings.map((listing) => ({
    listing,
    restaurantName: restaurantName(listing.restaurantSlug),
    windowLabel: formatPickupWindow(listing, now),
  }));

  const pastOrders: PastOrderEntry[] = past.map((request) => ({
    pickupLabel: pickupLabel(request.pickupAt),
    request,
    restaurantName: restaurantName(request.restaurantSlug),
    role: orderRole(request, userId),
  }));

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-4xl font-extrabold tracking-[-0.035em]">Orders</h1>
          <p className="text-sm text-muted-foreground">
            Test payments only. Order and payment changes appear automatically.
          </p>
        </div>
        <OrdersAutoRefresh active={sold.length > 0 || bought.length > 0 || activeListings.length > 0} />
      </header>

      <OrdersJumpNav />

      {unavailable ? (
        <div className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/5 p-4" role="alert">
          <p className="font-semibold">Your orders couldn&apos;t be loaded.</p>
          <p className="text-sm text-muted-foreground">
            Refresh to try again, or verify that the latest database migrations have been applied.
          </p>
        </div>
      ) : null}

      {justPlaced ? (
        <p
          className="flex items-start gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-400/30"
          role="status"
        >
          <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Order sent to the seller with payment reserved. You&apos;ll see here when they accept it.
        </p>
      ) : null}

      <ActiveListingsSection
        entries={activeListings}
        now={now.toISOString()}
        unavailable={activeListingsResult.unavailable}
      />

      <OrderList
        description="Orders on your listings. Accept or decline new ones, then send the buyer the GrubHub order details."
        empty="No one has bought your swipes yet."
        id="sold"
        title="For sale by me"
      >
        {sold.map((request) => (
          <IncomingRequestCard
            key={request.id}
            pickupLabel={pickupLabel(request.pickupAt)}
            request={request}
            restaurantName={restaurantName(request.restaurantSlug)}
            userId={userId}
          />
        ))}
      </OrderList>

      <OrderList
        description="Swipes you bought. Chat with the seller once they accept and confirm pickup after collecting your meal."
        empty="Nothing in progress. Swipes you buy show up here."
        id="bought"
        title="Purchased by me"
      >
        {bought.map((request) => (
          <PurchaseCard
            key={request.id}
            pickupLabel={pickupLabel(request.pickupAt)}
            request={request}
            restaurantName={restaurantName(request.restaurantSlug)}
            userId={userId}
          />
        ))}
      </OrderList>

      <PastOrdersSection orders={pastOrders} userId={userId} />
    </div>
  );
}
