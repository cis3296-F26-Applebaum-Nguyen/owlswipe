import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ListingCard } from "@/components/marketplace/listing-card";
import { ListingFilters } from "@/components/marketplace/listing-filters";
import { RestaurantLogo } from "@/components/marketplace/restaurant-logo";
import { SignInNotice } from "@/components/sign-in-notice";
import {
  filterListings,
  BREAKFAST_SWIPE_VALUE_IN_CENTS,
  MAX_SWIPES_PER_LISTING,
  parseListingFilters,
  SWIPE_VALUE_IN_CENTS,
} from "@/lib/marketplace";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { getAvailableListings } from "@/lib/data/listings";
import { getMarketplaceRestaurant } from "@/lib/restaurants";
import { formatCents } from "@/lib/utils";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const restaurant = getMarketplaceRestaurant((await params).slug);
  return { title: restaurant ? `${restaurant.name} swipes` : "Marketplace" };
}

export default async function RestaurantListingsPage({ params, searchParams }: Props) {
  const restaurant = getMarketplaceRestaurant((await params).slug);
  if (!restaurant) notFound();

  const [allListings, userId] = await Promise.all([getAvailableListings(restaurant.slug), getCurrentUserId()]);
  const listings = filterListings(allListings, parseListingFilters(await searchParams));
  const now = new Date();

  return (
    <div className="space-y-6">
      <Link className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" href="/marketplace">
        <ArrowLeft aria-hidden="true" className="size-4" />
        All restaurants
      </Link>

      <div className="flex items-center gap-4">
        <RestaurantLogo className="size-14" restaurant={restaurant} />
        <div>
          <h1 className="text-4xl font-extrabold tracking-[-0.035em]">{restaurant.name}</h1>
          {restaurant.location ? <p className="text-muted-foreground">{restaurant.location}</p> : null}
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        Each meal swipe is worth {formatCents(SWIPE_VALUE_IN_CENTS)} toward any food here (
        {formatCents(BREAKFAST_SWIPE_VALUE_IN_CENTS)} before 11 AM). Up to {MAX_SWIPES_PER_LISTING} swipes can be
        stacked in one order, and listings are sold as a bundle.
      </p>

      {userId ? null : (
        <SignInNotice>Sign in with your school email to see and buy {restaurant.name} swipes.</SignInNotice>
      )}

      <Suspense>
        <ListingFilters />
      </Suspense>

      <p aria-live="polite" className="text-sm text-muted-foreground">
        {listings.length} of {allListings.length} {allListings.length === 1 ? "listing" : "listings"}
      </p>

      {listings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-input p-8 text-center">
          <p className="font-medium">No swipes match these filters.</p>
          <Link
            className="mt-2 inline-block text-sm font-semibold text-primary hover:underline"
            href={`/marketplace/${restaurant.slug}`}
          >
            Clear filters
          </Link>
        </div>
      ) : (
        <ul className="grid gap-3">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} now={now} />
          ))}
        </ul>
      )}
    </div>
  );
}
