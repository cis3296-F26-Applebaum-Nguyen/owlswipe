import { Clock } from "lucide-react";

import { BuyButton } from "@/components/marketplace/buy-button";
import { DemoBadge } from "@/components/marketplace/demo-badge";
import { RestaurantLogo } from "@/components/marketplace/restaurant-logo";
import { formatPickupWindow, type MarketplaceListing } from "@/lib/marketplace";
import { getRestaurant } from "@/lib/restaurants";
import { formatCents } from "@/lib/utils";

// Kept for the sell form and checkout. Both bundle sizes share the brand colors now:
// the ticket itself says how many swipes it holds.
const swipeStyle = {
  card: "bg-card ring-border",
  badge: "bg-primary/10 text-primary ring-primary/25",
  accent: "text-primary",
} as const;
export const swipeStyles = { 1: swipeStyle, 2: swipeStyle } as const;

type ListingCardProps = {
  listing: MarketplaceListing;
  now: Date;
  /** The sell page previews a listing without a Buy button. */
  showBuyButton?: boolean;
  /** Pages that list several restaurants name the restaurant on each ticket. */
  showRestaurant?: boolean;
};

/** Half of a punched hole, sitting on the tear line where it meets the ticket's edge. */
function Notch({ edge }: { edge: "top" | "bottom" }) {
  return (
    <span
      aria-hidden="true"
      className={
        edge === "top"
          ? "absolute -top-px left-[-1px] size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-border bg-background [clip-path:inset(50%_0_0_0)]"
          : "absolute -bottom-px left-[-1px] size-5 -translate-x-1/2 translate-y-1/2 rounded-full border border-border bg-background [clip-path:inset(0_0_50%_0)]"
      }
    />
  );
}

/** A listing drawn as a dining-hall meal ticket: details on the left, the price on a tear-off stub. */
export function ListingCard({ listing, now, showBuyButton = true, showRestaurant = false }: ListingCardProps) {
  const restaurant = showRestaurant ? getRestaurant(listing.restaurantSlug) : undefined;
  const swipes = `${listing.swipeCount} meal ${listing.swipeCount === 1 ? "swipe" : "swipes"}`;
  const perSwipe = Math.round(listing.totalPriceInCents / listing.swipeCount);

  return (
    <li className="flex min-w-0 rounded-xl border border-border bg-card">
      <div className="flex min-w-0 flex-1 items-center gap-3 p-4">
        {restaurant ? <RestaurantLogo className="size-11" restaurant={restaurant} /> : null}
        <div className="min-w-0 space-y-1">
          <p className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold">{restaurant ? restaurant.name : swipes}</span>
            {listing.isDemo ? <DemoBadge /> : null}
          </p>
          {restaurant ? <p className="text-sm text-muted-foreground">{swipes}</p> : null}
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <Clock aria-hidden="true" className="mt-[3px] size-3.5 shrink-0" />
            <span>{formatPickupWindow(listing, now)}</span>
          </p>
        </div>
      </div>

      <div className="relative flex w-28 shrink-0 flex-col items-center justify-center gap-2 border-l-2 border-dashed border-input px-3 py-4 sm:w-32">
        <Notch edge="top" />
        <Notch edge="bottom" />
        <div className="text-center">
          <p className="text-2xl leading-none font-extrabold tracking-tight tabular-nums">
            {formatCents(listing.totalPriceInCents)}
          </p>
          {listing.swipeCount > 1 ? (
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">{formatCents(perSwipe)} each</p>
          ) : null}
        </div>
        {showBuyButton ? <BuyButton listing={listing} /> : null}
      </div>
    </li>
  );
}
