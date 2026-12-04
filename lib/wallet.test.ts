import { describe, expect, it } from "vitest";

import { walletSnapshot } from "@/lib/wallet";
import type { WalletTransaction } from "@/src/server/modules/wallet";

function payment(type: WalletTransaction["type"], status: WalletTransaction["status"], amountInCents: number): WalletTransaction {
  return { id: `${type}-${status}`, type, status, amountInCents, orderId: null, createdAt: "2026-12-03T15:00:00Z" };
}

describe("wallet accounting", () => {
  it("doesn't debit wallet funds for a direct card purchase or credit a card refund", () => {
    expect(walletSnapshot([
      payment("deposit", "succeeded", 1000),
      { ...payment("purchase", "pending", 700), fundingSource: "card" },
      { ...payment("purchase", "succeeded", 500), fundingSource: "card" },
      { ...payment("refund", "succeeded", 500), fundingSource: "card" },
    ])).toEqual({ availableInCents: 1000, pendingInCents: 0 });
  });

  it("starts a new account at zero", () => {
    expect(walletSnapshot([])).toEqual({ availableInCents: 0, pendingInCents: 0 });
  });

  it("credits completed deposits, earnings and refunds and subtracts purchases and cash-outs", () => {
    expect(walletSnapshot([
      payment("deposit", "succeeded", 3000),
      payment("sale", "succeeded", 800),
      payment("purchase", "succeeded", 700),
      payment("refund", "succeeded", 200),
      payment("cash_out", "succeeded", 1000),
    ])).toEqual({ availableInCents: 2300, pendingInCents: 0 });
  });

  it("reserves pending debits without making pending credits spendable", () => {
    expect(walletSnapshot([
      payment("deposit", "succeeded", 3000),
      payment("purchase", "pending", 700),
      payment("cash_out", "pending", 1000),
      payment("sale", "pending", 800),
      payment("deposit", "pending", 5000),
      payment("refund", "pending", 200),
    ])).toEqual({ availableInCents: 1300, pendingInCents: 800 });
  });

  it("ignores failed payments of every type", () => {
    const types = ["deposit", "purchase", "sale", "refund", "cash_out"] as const;
    expect(walletSnapshot(types.map((type) => payment(type, "failed", 500))))
      .toEqual({ availableInCents: 0, pendingInCents: 0 });
  });

  it("doesn't debit a reservation twice when its status becomes succeeded", () => {
    const deposit = payment("deposit", "succeeded", 1000);
    const pending = payment("purchase", "pending", 700);
    expect(walletSnapshot([deposit, pending])).toEqual(walletSnapshot([deposit, { ...pending, status: "succeeded" }]));
    expect(walletSnapshot([deposit, { ...pending, status: "failed" }]).availableInCents).toBe(1000);
  });

  it("moves successful sales from pending into available funds", () => {
    const sale = payment("sale", "pending", 800);
    expect(walletSnapshot([sale])).toEqual({ availableInCents: 0, pendingInCents: 800 });
    expect(walletSnapshot([{ ...sale, status: "succeeded" }])).toEqual({ availableInCents: 800, pendingInCents: 0 });
  });

  it("doesn't hide a ledger deficit by silently clamping it to zero", () => {
    expect(walletSnapshot([payment("purchase", "succeeded", 500)]).availableInCents).toBe(-500);
  });

  it("subtracts succeeded and pending payment reversals from available balance", () => {
    expect(walletSnapshot([
      payment("deposit", "succeeded", 1000),
      payment("purchase", "succeeded", 800),
      payment("reversal", "succeeded", 500),
    ])).toEqual({ availableInCents: -300, pendingInCents: 0 });
  });
});
