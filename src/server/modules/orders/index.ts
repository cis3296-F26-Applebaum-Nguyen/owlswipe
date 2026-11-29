export type OrderStatus =
  | "payment_pending"
  // The seller still has to accept the buyer's order (see lib/orders.ts).
  | "awaiting_seller"
  | "declined"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "reported";

export type OrderSummary = {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  swipeCount: number;
  totalInCents: number;
  /** Start of the buyer's 15-minute pickup slot. */
  pickupAt: string;
  status: OrderStatus;
  createdAt: string;
};

export interface OrdersService {
  getForCurrentUser(): Promise<OrderSummary[]>;
  reserve(listingId: string, pickupAt: string, orderDetails: string): Promise<OrderSummary>;
  complete(orderId: string): Promise<OrderSummary>;
  reportProblem(orderId: string, reason: string): Promise<OrderSummary>;
}
