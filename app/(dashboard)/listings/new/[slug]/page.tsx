import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { NewListingForm } from "@/components/listings/new-listing-form";
import { RestaurantLogo } from "@/components/marketplace/restaurant-logo";
import { getMarketplaceRestaurant } from "@/lib/restaurants";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const restaurant = getMarketplaceRestaurant((await params).slug);
  return { title: restaurant ? `Sell a ${restaurant.name} swipe` : "Sell a swipe" };
}

export default async function NewRestaurantListingPage({ params }: Props) {
  // The day and time options depend on the current time, so never serve a cached copy.
  await connection();

  const restaurant = getMarketplaceRestaurant((await params).slug);
  if (!restaurant) notFound();

  return (
    <div className="space-y-6">
      <Link className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" href="/listings/new">
        <ArrowLeft aria-hidden="true" className="size-4" />
        All restaurants
      </Link>

      <div className="flex items-center gap-4">
        <RestaurantLogo className="size-14" restaurant={restaurant} />
        <div>
          <h1 className="text-4xl font-extrabold tracking-[-0.035em]">Sell a {restaurant.name} swipe</h1>
          {restaurant.location ? <p className="text-muted-foreground">{restaurant.location}</p> : null}
        </div>
      </div>

      <NewListingForm now={new Date().toISOString()} restaurant={restaurant} />
    </div>
  );
}
