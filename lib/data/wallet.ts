import "server-only";

import { cache } from "react";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { walletSnapshot } from "@/lib/wallet";
import type { WalletSnapshot, WalletTransaction } from "@/src/server/modules/wallet";

type PaymentRow = {
  id: string;
  amount_in_cents: number;
  type: WalletTransaction["type"];
  status: WalletTransaction["status"];
  order_id: string | null;
  created_at: string;
};

type WalletOverview = {
  wallet: WalletSnapshot | null;
  transactions: WalletTransaction[];
};

const PAGE_SIZE = 100;

/** Request-scoped cache shares one result across the header and page, never across users. */
export const getWalletOverview = cache(async (): Promise<WalletOverview> => {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return { wallet: walletSnapshot([]), transactions: [] };

    // Use the user's session and RLS, not the service-role client.
    const supabase = await createClient();
    const transactions: WalletTransaction[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await supabase
        .from("payments")
        .select("id, amount_in_cents, type, status, order_id, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) throw new Error(`Couldn't load wallet: ${error.message}`);
      const rows = data as PaymentRow[];
      transactions.push(...rows.map((row) => ({
        id: row.id,
        amountInCents: row.amount_in_cents,
        type: row.type,
        status: row.status,
        orderId: row.order_id,
        createdAt: row.created_at,
      })));
      // Read all pages so the balance isn't calculated from just recent activity.
      if (rows.length < PAGE_SIZE) break;
    }

    return { wallet: walletSnapshot(transactions), transactions };
  } catch (error) {
    console.error(error);
    // A failed query is not a zero balance. Other pages can still render.
    return { wallet: null, transactions: [] };
  }
});

export async function getWalletSnapshot() {
  return (await getWalletOverview()).wallet;
}
