import type { Metadata } from "next";

import { HomeDashboard } from "@/components/home-dashboard";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { getAvailableListings } from "@/lib/data/listings";
import { getWalletSnapshot } from "@/lib/placeholder-data";

export const metadata: Metadata = {
  title: "Home",
};

export default async function HomePage() {
  const [listings, wallet, userId] = await Promise.all([
    getAvailableListings(),
    getWalletSnapshot(),
    getCurrentUserId(),
  ]);

  return <HomeDashboard listings={listings} now={new Date()} signedIn={Boolean(userId)} wallet={wallet} />;
}
