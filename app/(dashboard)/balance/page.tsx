import type { Metadata } from "next";

import { BalanceDashboard } from "@/components/balance-dashboard";
import { getWalletSnapshot } from "@/lib/placeholder-data";

export const metadata: Metadata = {
  title: "Balance",
};

export default async function BalancePage() {
  const wallet = await getWalletSnapshot();

  return <BalanceDashboard wallet={wallet} />;
}
