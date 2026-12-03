import type { Metadata } from "next";

import { BalanceDashboard } from "@/components/balance-dashboard";
import { getWalletOverview } from "@/lib/data/wallet";

export const metadata: Metadata = {
  title: "Balance",
};

export default async function BalancePage() {
  const { wallet, transactions } = await getWalletOverview();

  return <BalanceDashboard wallet={wallet} transactions={transactions} />;
}
