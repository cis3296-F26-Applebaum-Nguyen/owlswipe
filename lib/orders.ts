/**
 * After checkout, an order waits for the seller. They read the buyer's order, check the
 * real price in GrubHub, and accept it or decline it with a reason (the payment hold is
 * then released).
 */
export type OrderRequestStatus = "payment_pending" | "awaiting_seller" | "accepted" | "declined" | "completed" | "cancelled" | "reported";

export const orderStatusStyles: Record<OrderRequestStatus, { label: string; className: string }> = {
  payment_pending: { label: "Awaiting payment", className: "bg-muted text-muted-foreground ring-border" },
  awaiting_seller: { label: "Waiting for seller", className: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-200 dark:ring-amber-400/30" },
  accepted: { label: "Accepted", className: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-200 dark:ring-emerald-400/30" },
  completed: { label: "Completed", className: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-200 dark:ring-emerald-400/30" },
  declined: { label: "Declined", className: "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-200 dark:ring-rose-400/30" },
  cancelled: { label: "Cancelled", className: "bg-muted text-muted-foreground ring-border" },
  reported: { label: "Problem reported", className: "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-200 dark:ring-rose-400/30" },
};

export const declineReasons = [
  { value: "over_budget", label: "Doesn't fit the swipe budget" },
  { value: "item_unavailable", label: "An item isn't available" },
  { value: "unclear", label: "Order is unclear" },
  { value: "other", label: "Other" },
] as const;

export type DeclineReason = (typeof declineReasons)[number]["value"];

export type OrderRequest = {
  id: string;
  restaurantSlug: string;
  swipeCount: number;
  totalPriceInCents: number;
  /** Start of the buyer's 15-minute pickup slot (ISO). */
  pickupAt: string;
  /** Exactly what the buyer wants, typed at checkout. */
  orderDetails: string;
  /** Swipe value × swipe count at the pickup time. */
  budgetInCents: number;
  buyerFirstName: string;
  status: OrderRequestStatus;
  declineReason?: DeclineReason;
  /** Optional note from the seller, shown to the buyer. */
  declineNote?: string;
  buyerId?: string;
  sellerId?: string;
  pickupReference?: string;
  paymentId?: string;
  paymentStatus?: string;
};

export function declineReasonLabel(reason: DeclineReason) {
  return declineReasons.find((option) => option.value === reason)?.label ?? "Declined";
}

export const DECLINE_NOTE_MAX_LENGTH = 200;
