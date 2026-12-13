import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { HomeDashboard } from "@/components/home-dashboard";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { getAvailableListings } from "@/lib/data/listings";
import { getWalletSnapshot } from "@/lib/data/wallet";

export const metadata: Metadata = {
  title: "Home",
};

export default async function HomePage() {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/login?next=/");

  const [listings, wallet] = await Promise.all([getAvailableListings(), getWalletSnapshot()]);

  return <HomeDashboard listings={listings} now={new Date()} signedIn wallet={wallet} />;
}
