import { ChevronRight, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { RestaurantLogo } from "@/components/marketplace/restaurant-logo";
import { SignInNotice } from "@/components/sign-in-notice";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { getListingCountsByRestaurant } from "@/lib/data/listings";
import { marketplaceRestaurants } from "@/lib/restaurants";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Marketplace",
};

export default async function MarketplacePage() {
  const [counts, userId] = await Promise.all([getListingCountsByRestaurant(), getCurrentUserId()]);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-4xl font-extrabold tracking-[-0.035em]">Marketplace</h1>
        <p className="text-muted-foreground">Pick a restaurant to see the meal swipes students are selling.</p>
      </div>

      {userId ? null : (
        <SignInNotice>Sign in with your school email to see the swipes students are selling.</SignInNotice>
      )}

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {marketplaceRestaurants.map((restaurant) => {
          const count = counts.get(restaurant.slug) ?? 0;

          return (
            <li className="min-w-0" key={restaurant.slug}>
              <Link
                className={cn(
                  "flex items-center gap-4 rounded-xl bg-card p-3 ring-1 ring-border transition-colors hover:bg-muted",
                  count === 0 && "opacity-60",
                )}
                href={`/marketplace/${restaurant.slug}`}
              >
                <RestaurantLogo restaurant={restaurant} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{restaurant.name}</p>
                  {restaurant.location ? (
                    <p className="truncate text-sm text-muted-foreground">{restaurant.location}</p>
                  ) : null}
                </div>
                <span
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums",
                    count > 0 ? "bg-primary/10 text-primary" : "bg-card text-muted-foreground",
                  )}
                >
                  <ReceiptText aria-hidden="true" className="size-3.5" />
                  {count} {count === 1 ? "listing" : "listings"}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
