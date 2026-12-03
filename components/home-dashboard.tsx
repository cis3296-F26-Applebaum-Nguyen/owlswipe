import { Plus } from "lucide-react";
import Link from "next/link";

import { ListingCard } from "@/components/marketplace/listing-card";
import { SignInNotice } from "@/components/sign-in-notice";
import { Button } from "@/components/ui/button";
import { type MarketplaceListing, marketplaceStats } from "@/lib/marketplace";
import { formatCents } from "@/lib/utils";
import type { WalletSnapshot } from "@/src/server/modules/wallet";

type HomeDashboardProps = {
  /** Available listings, cheapest first. */
  listings: MarketplaceListing[];
  now: Date;
  signedIn: boolean;
  wallet: WalletSnapshot | null;
};

/** How many tickets the home page shows before sending people to the marketplace. */
const HOME_LISTING_LIMIT = 6;

function summary(listings: MarketplaceListing[]) {
  const stats = marketplaceStats(listings);
  if (stats.swipesForSale === 0 || stats.lowestPerSwipeInCents === null) return null;
  const swipes = `${stats.swipesForSale} ${stats.swipesForSale === 1 ? "swipe" : "swipes"}`;
  return `${swipes} for sale right now, from ${formatCents(stats.lowestPerSwipeInCents)} a swipe.`;
}

export function HomeDashboard({ listings, now, signedIn, wallet }: HomeDashboardProps) {
  const shown = listings.slice(0, HOME_LISTING_LIMIT);
  const line = summary(listings);

  return (
    <div className="space-y-14">
      <section aria-labelledby="today-heading" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-4xl font-extrabold tracking-[-0.035em] sm:text-5xl" id="today-heading">
              Swipes on campus today
            </h1>
            <p className="text-lg text-muted-foreground">
              {line ?? "Buy a meal swipe from another student, or sell the ones you won't use."}
            </p>
          </div>
          {shown.length > 0 ? (
            <Button asChild size="lg">
              <Link href="/listings/new">
                <Plus aria-hidden="true" />
                Sell a swipe
              </Link>
            </Button>
          ) : null}
        </div>

        {!signedIn ? (
          <SignInNotice>Sign in with your school email to see the swipes students are selling.</SignInNotice>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-start gap-4 rounded-xl border-2 border-dashed border-input p-8 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-xl font-bold">No swipes listed yet</h2>
              <p className="text-muted-foreground">List one and it shows up here for every Owl on campus.</p>
            </div>
            <Button asChild size="lg">
              <Link href="/listings/new">
                <Plus aria-hidden="true" />
                Sell a swipe
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <ul className="grid gap-3 md:grid-cols-2">
              {shown.map((listing) => (
                <ListingCard key={listing.id} listing={listing} now={now} showRestaurant />
              ))}
            </ul>
            <Link className="inline-block font-semibold text-primary hover:underline" href="/marketplace">
              {listings.length > shown.length ? `See all ${listings.length} listings` : "Browse by restaurant"}
            </Link>
          </>
        )}
      </section>

      {signedIn ? (
        <section aria-labelledby="wallet-heading" className="border-t border-border pt-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="flex flex-wrap gap-x-12 gap-y-4">
              <h2 className="sr-only" id="wallet-heading">
                Your wallet
              </h2>
              <div>
                <p className="text-sm text-muted-foreground">Available</p>
                <p className="text-3xl font-extrabold tracking-tight tabular-nums">
                  {wallet ? formatCents(wallet.availableInCents) : "Unavailable"}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Pending from sales</p>
                <p className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold tracking-tight text-gold-ink tabular-nums">
                    {wallet ? formatCents(wallet.pendingInCents) : "Unavailable"}
                  </span>
                  <span className="text-sm text-muted-foreground">until the buyer picks up</span>
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button asChild variant="outline">
                <Link href="/balance#add-funds">
                  <Plus aria-hidden="true" />
                  Add funds
                </Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href="/balance">Wallet details</Link>
              </Button>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
