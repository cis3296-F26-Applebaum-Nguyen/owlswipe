import { ArrowLeft, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CheckoutForm } from "@/components/checkout/checkout-form";
import { swipeStyles } from "@/components/marketplace/listing-card";
import { RestaurantLogo } from "@/components/marketplace/restaurant-logo";
import {
  findPickupSlot,
  formatPickupSlot,
  formatPickupWindow,
  orderBudget,
  parseOrderDetails,
} from "@/lib/marketplace";
import { getListing } from "@/lib/data/listings";
import { getWalletSnapshot } from "@/lib/data/wallet";
import { getRestaurant } from "@/lib/restaurants";
import { cn, formatCents } from "@/lib/utils";

export const metadata: Metadata = { title: "Checkout" };

const CARD_CHECKOUT_WINDOW_MS = 4 * 24 * 60 * 60 * 1000;

type Props = {
  params: Promise<{ listingId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function CheckoutPage({ params, searchParams }: Props) {
  const listing = await getListing((await params).listingId);
  const restaurant = listing && getRestaurant(listing.restaurantSlug);
  if (!listing || !restaurant) notFound();

  const query = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const now = new Date();
  const slot = findPickupSlot(listing, first(query.pickup), now);
  const order = parseOrderDetails(first(query.order));
  const wallet = await getWalletSnapshot();
  const style = swipeStyles[listing.swipeCount === 2 ? 2 : 1];
  const backHref = `/marketplace/${restaurant.slug}` as const;
  const cardCheckoutAllowed = slot ? slot.getTime() <= now.getTime() + CARD_CHECKOUT_WINDOW_MS : true;

  return (
    <div className="space-y-6">
      <Link className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" href={backHref}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to {restaurant.name}
      </Link>

      <h1 className="text-4xl font-extrabold tracking-[-0.035em]">Checkout</h1>

      {!slot || !order ? (
        <div className="rounded-xl border border-dashed border-input p-8 text-center">
          <p className="font-medium">
            {!slot ? "That pickup time isn't available anymore." : "Tell the seller what you want to order."}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {!slot ? "Slots need to be at least 30 minutes away." : "Click Buy again and fill in your order."}
          </p>
          <Link className="mt-3 inline-block text-sm font-semibold text-primary hover:underline" href={backHref}>
            Choose another time
          </Link>
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
          {/* Summary comes first on phones; on desktop it moves to the right column. */}
          <aside className="space-y-4 rounded-xl bg-card p-5 ring-1 ring-border lg:sticky lg:top-6 lg:order-last">
            <h2 className="font-semibold">Order summary</h2>

            <div className="flex items-center gap-3">
              <RestaurantLogo className="size-11" restaurant={restaurant} />
              <div className="min-w-0">
                <p className="font-medium">{restaurant.name}</p>
                {restaurant.location ? <p className="text-xs text-muted-foreground">{restaurant.location}</p> : null}
              </div>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Bundle</dt>
                <dd className={cn("font-medium", style.accent)}>
                  {listing.swipeCount} meal {listing.swipeCount === 1 ? "swipe" : "swipes"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Pickup</dt>
                <dd className="text-right">
                  <span className="font-medium">{formatPickupSlot(slot, now)}</span>
                  <Link className="ml-2 text-xs font-semibold text-primary hover:underline" href={backHref}>
                    Change
                  </Link>
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="flex justify-between gap-4 text-muted-foreground">
                  Your order
                  <Link className="text-xs font-semibold text-primary hover:underline" href={backHref}>
                    Change
                  </Link>
                </dt>
                <dd className="whitespace-pre-wrap break-words rounded-md bg-muted p-2.5 text-foreground">{order}</dd>
                <dd className="text-xs text-muted-foreground">
                  Budget: up to {formatCents(orderBudget(listing, slot).totalInCents)}
                  {orderBudget(listing, slot).breakfast ? " (breakfast swipe value)" : ""}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Seller window</dt>
                <dd className="text-right text-foreground">{formatPickupWindow(listing, now)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-border pt-3 text-base">
                <dt className="font-semibold">Total</dt>
                <dd className="text-2xl font-extrabold tabular-nums">{formatCents(listing.totalPriceInCents)}</dd>
              </div>
            </dl>

            <div className="space-y-2 rounded-lg bg-muted p-3 text-xs text-foreground">
              <p className="flex items-center gap-1.5 font-medium text-foreground">
                <ShieldCheck aria-hidden="true" className="size-4 text-emerald-500 dark:text-emerald-300" />
                Payment held until the seller accepts
              </p>
              <ol className="list-decimal space-y-1 pl-4">
                <li>The seller checks your order. If it doesn&apos;t fit the budget, they decline and the hold is released.</li>
                <li>When the seller accepts, you&apos;re charged.</li>
                <li>At your pickup time, they place the GrubHub order and send you the order number and name. Missed pickups aren&apos;t refunded.</li>
              </ol>
            </div>
          </aside>

          <CheckoutForm
            balanceInCents={wallet?.availableInCents ?? null}
            cardCheckoutAllowed={cardCheckoutAllowed}
            listingId={listing.id}
            orderDetails={order}
            pickupAt={slot.toISOString()}
            totalInCents={listing.totalPriceInCents}
          />
        </div>
      )}
    </div>
  );
}
