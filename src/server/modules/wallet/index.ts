export type WalletSnapshot = {
  availableInCents: number;
  pendingInCents: number;
};

export type WalletTransactionType =
  | "deposit"
  | "purchase"
  | "sale"
  | "refund"
  | "cash_out"
  | "reversal";

export type WalletTransaction = {
  id: string;
  amountInCents: number;
  type: WalletTransactionType;
  status: "pending" | "succeeded" | "failed";
  orderId: string | null;
  fundingSource?: "wallet" | "card";
  paymentId?: string;
  createdAt: string;
};

export interface WalletService {
  getSnapshot(): Promise<WalletSnapshot>;
  getTransactions(): Promise<WalletTransaction[]>;
  requestCashOut(amountInCents: number): Promise<void>;
}
