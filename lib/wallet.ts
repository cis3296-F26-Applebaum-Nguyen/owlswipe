import type { WalletSnapshot, WalletTransaction, WalletTransactionType } from "@/src/server/modules/wallet";

export const transactionLabels: Record<WalletTransactionType, string> = {
  deposit: "Funds added",
  purchase: "Swipe purchase",
  sale: "Swipe earnings",
  refund: "Purchase refund",
  cash_out: "Cash out",
  reversal: "Payment reversal",
};

export function isWalletCredit(type: WalletTransactionType) {
  return type === "deposit" || type === "sale" || type === "refund";
}

/**
 * Wallet purchases/cash-outs debit it; deposits/sales/refunds credit it.
 * Direct card purchases are history entries, not wallet movements.
 * Pending debits reserve funds; pending credits are never spendable.
 */
export function walletSnapshot(transactions: WalletTransaction[]): WalletSnapshot {
  let availableInCents = 0;
  let pendingInCents = 0;

  for (const transaction of transactions) {
    if (transaction.fundingSource === "card") continue;
    if (transaction.status === "failed") continue;
    const credit = isWalletCredit(transaction.type);
    if (transaction.status === "succeeded") {
      availableInCents += transaction.amountInCents * (credit ? 1 : -1);
    } else if (!credit) {
      availableInCents -= transaction.amountInCents;
    } else if (transaction.type === "sale") {
      pendingInCents += transaction.amountInCents;
    }
  }

  return { availableInCents, pendingInCents };
}
