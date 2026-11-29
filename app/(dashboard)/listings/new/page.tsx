import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { RestaurantLogo } from "@/components/marketplace/restaurant-logo";
import { SignInNotice } from "@/components/sign-in-notice";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { getListingCountsByRestaurant } from "@/lib/data/listings";
import { marketplaceRestaurants } from "@/lib/restaurants";

export const metadata: Metadata = {
  title: "Sell a swipe",
};

export default async function NewListingPage() {
  const [counts, userId] = await Promise.all([getListingCountsByRestaurant(), getCurrentUserId()]);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Sell a swipe</h1>
        <p className="text-slate-400">Pick the restaurant where you&apos;ll place the buyer&apos;s order on GrubHub.</p>
      </div>

      {userId ? null : <SignInNotice>Sign in with your school email to sell a swipe.</SignInNotice>}

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {marketplaceRestaurants.map((restaurant) => {
          const count = counts.get(restaurant.slug) ?? 0;

          return (
            <li className="min-w-0" key={restaurant.slug}>
              <Link
                className="flex items-center gap-4 rounded-xl bg-white/5 p-3 ring-1 ring-white/10 transition-colors hover:bg-white/10"
                href={`/listings/new/${restaurant.slug}`}
              >
                <RestaurantLogo restaurant={restaurant} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{restaurant.name}</p>
                  {restaurant.location ? (
                    <p className="truncate text-sm text-slate-400">{restaurant.location}</p>
                  ) : null}
                </div>
                <span className="shrink-0 text-xs tabular-nums text-slate-400">
                  {count === 0 ? "No one selling" : `${count} for sale`}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
