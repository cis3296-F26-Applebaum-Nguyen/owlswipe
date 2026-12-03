import type { OrderStatus } from "@/src/server/modules/orders";

/**
 * After checkout, an order waits for the seller. They read the buyer's order, check the
 * real price in GrubHub, and accept it ("confirmed") or decline it with a reason (the
 * payment hold is then released).
 */
export type { OrderStatus };

export const declineReasons = [
  { value: "over_budget", label: "Doesn't fit the swipe budget" },
  { value: "item_unavailable", label: "An item isn't available" },
  { value: "unclear", label: "Order is unclear" },
  { value: "other", label: "Other" },
] as const;

export type DeclineReason = (typeof declineReasons)[number]["value"];

export function isDeclineReason(value: unknown): value is DeclineReason {
  return declineReasons.some((option) => option.value === value);
}

export type OrderRequest = {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  restaurantSlug: string;
  swipeCount: number;
  totalPriceInCents: number;
  /** Start of the buyer's 15-minute pickup slot (ISO). */
  pickupAt: string;
  /** Exactly what the buyer wants, typed at checkout. */
  orderDetails: string;
  /** Swipe value × swipe count at the pickup time. */
  budgetInCents: number;
  /** The buyer's display name, shown to the seller. Empty if they haven't set one. */
  buyerName: string;
  status: OrderStatus;
  declineReason?: DeclineReason;
  /** Optional note from the seller, shown to the buyer. */
  declineNote?: string;
  createdAt: string;
};

export function declineReasonLabel(reason: DeclineReason) {
  return declineReasons.find((option) => option.value === reason)?.label ?? "Declined";
}

export const DECLINE_NOTE_MAX_LENGTH = 200;

/** Orders that are over: they move from the active lists to "Past orders". */
export function isFinishedOrder(status: OrderStatus) {
  return status === "completed" || status === "declined" || status === "cancelled";
}

/** Splits the signed-in user's orders into the sections of the Orders page. */
export function groupOrders(orders: OrderRequest[], userId: string) {
  return {
    /** Orders on the user's listings that still need the seller: new requests and accepted ones. */
    selling: orders.filter((order) => order.sellerId === userId && !isFinishedOrder(order.status)),
    /** The user's purchases that are still in progress. */
    buying: orders.filter((order) => order.buyerId === userId && !isFinishedOrder(order.status)),
    /** Finished purchases, newest first (the query already orders by creation time). */
    pastPurchases: orders.filter((order) => order.buyerId === userId && isFinishedOrder(order.status)),
  };
}

/** Label and colors for each status, shared by the Orders page, past orders and invoices. */
export const orderStatusStyles: Record<OrderStatus, { label: string; className: string }> = {
  payment_pending: {
    label: "Payment pending",
    className: "bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 ring-slate-200 dark:ring-white/15",
  },
  awaiting_seller: {
    label: "Waiting for seller",
    className: "bg-amber-50 dark:bg-amber-400/10 text-amber-800 dark:text-amber-200 ring-amber-200 dark:ring-amber-400/30",
  },
  confirmed: {
    label: "Accepted",
    className: "bg-emerald-50 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-200 ring-emerald-200 dark:ring-emerald-400/30",
  },
  completed: {
    label: "Completed",
    className: "bg-emerald-50 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-200 ring-emerald-200 dark:ring-emerald-400/30",
  },
  declined: {
    label: "Declined",
    className: "bg-rose-50 dark:bg-rose-400/10 text-rose-800 dark:text-rose-200 ring-rose-200 dark:ring-rose-400/30",
  },
  cancelled: {
    label: "Canceled",
    className: "bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 ring-slate-200 dark:ring-white/15",
  },
  reported: {
    label: "Reported",
    className: "bg-rose-50 dark:bg-rose-400/10 text-rose-800 dark:text-rose-200 ring-rose-200 dark:ring-rose-400/30",
  },
};
