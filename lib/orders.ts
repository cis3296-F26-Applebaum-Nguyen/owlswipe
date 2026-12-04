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

/** The GrubHub order number and the name the order is under, for the buyer at the counter. */
export type PickupDetails = { orderNumber: string; name: string };

export const PICKUP_DETAIL_MAX_LENGTH = 40;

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
  /** What the seller sends once they place the GrubHub order. */
  pickupDetails?: PickupDetails;
  /** Legacy free-text pickup note if set before structured pickup details. */
  pickupReference?: string;
  paymentId?: string;
  paymentStatus?: string;
  createdAt: string;
};

export function hasPickupDetails(order: Pick<OrderRequest, "pickupDetails" | "pickupReference">) {
  return Boolean(order.pickupDetails || order.pickupReference?.trim());
}

export function declineReasonLabel(reason: DeclineReason) {
  return declineReasons.find((option) => option.value === reason)?.label ?? "Declined";
}

export const DECLINE_NOTE_MAX_LENGTH = 200;

/** Orders that are over: they move from the active lists to "Past orders". */
export function isFinishedOrder(status: OrderStatus) {
  return status === "completed" || status === "declined" || status === "cancelled";
}

/** Whether the signed-in user sold or bought this order. */
export function orderRole(order: OrderRequest, userId: string): "sold" | "bought" {
  return order.sellerId === userId ? "sold" : "bought";
}

/**
 * Splits the signed-in user's orders into the sections of the Orders page. Lists keep the
 * query's order (newest first). Sellers only see orders once payment is authorized.
 */
export function groupOrders(orders: OrderRequest[], userId: string) {
  const active = orders.filter((order) => !isFinishedOrder(order.status));
  return {
    /** Orders on the user's listings that are still in progress: new requests and accepted ones. */
    sold: active.filter((order) => order.sellerId === userId && order.status !== "payment_pending"),
    /** The user's purchases that are still in progress, including unfinished checkouts. */
    bought: active.filter((order) => order.buyerId === userId),
    /** Finished orders, sold and bought. */
    past: orders.filter(
      (order) => isFinishedOrder(order.status) && (order.buyerId === userId || order.sellerId === userId),
    ),
  };
}

/** The chat opens once the seller accepts, and only then can either side send messages. */
export function isChatOpen(status: OrderStatus) {
  return status === "confirmed";
}

export const CHAT_MESSAGE_MAX_LENGTH = 1000;

export type ChatMessage = {
  id: string;
  orderId: string;
  senderId: string;
  body: string;
  kind: "text" | "order_details";
  createdAt: string;
};

/** Label and colors for each status, shared by the Orders page, past orders and invoices. */
export const orderStatusStyles: Record<OrderStatus, { label: string; className: string }> = {
  payment_pending: {
    label: "Awaiting payment",
    className: "bg-muted text-muted-foreground ring-border",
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
    label: "Cancelled",
    className: "bg-muted text-muted-foreground ring-border",
  },
  reported: {
    label: "Problem reported",
    className: "bg-rose-50 dark:bg-rose-400/10 text-rose-800 dark:text-rose-200 ring-rose-200 dark:ring-rose-400/30",
  },
};
