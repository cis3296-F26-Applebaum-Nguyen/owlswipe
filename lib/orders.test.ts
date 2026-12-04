import { describe, expect, it } from "vitest";

import {
  groupOrders,
  hasPickupDetails,
  isChatOpen,
  isDeclineReason,
  type OrderRequest,
  orderRole,
  type OrderStatus,
} from "@/lib/orders";

const me = "user-me";
const other = "user-other";

const order = (id: string, buyerId: string, sellerId: string, status: OrderStatus): OrderRequest => ({
  id,
  listingId: `listing-${id}`,
  buyerId,
  sellerId,
  restaurantSlug: "chick-fil-a",
  swipeCount: 1,
  totalPriceInCents: 800,
  pickupAt: "2026-12-04T17:30:00Z",
  orderDetails: "8 ct Nuggets Meal",
  budgetInCents: 1070,
  buyerName: "",
  status,
  createdAt: "2026-12-03T17:00:00Z",
});

describe("groupOrders", () => {
  const orders = [
    order("sell-new", other, me, "awaiting_seller"),
    order("sell-accepted", other, me, "confirmed"),
    order("sell-declined", other, me, "declined"),
    order("buy-new", me, other, "awaiting_seller"),
    order("buy-accepted", me, other, "confirmed"),
    order("buy-declined", me, other, "declined"),
    order("buy-done", me, other, "completed"),
    order("buy-cancelled", me, other, "cancelled"),
  ];
  const ids = (list: OrderRequest[]) => list.map((item) => item.id);

  it("lists open orders on the user's listings as sold", () => {
    expect(ids(groupOrders(orders, me).sold)).toEqual(["sell-new", "sell-accepted"]);
  });

  it("lists the user's open purchases as bought", () => {
    expect(ids(groupOrders(orders, me).bought)).toEqual(["buy-new", "buy-accepted"]);
  });

  it("moves finished orders, sold and bought, to past", () => {
    expect(ids(groupOrders(orders, me).past)).toEqual(["sell-declined", "buy-declined", "buy-done", "buy-cancelled"]);
  });

  it("shows nothing for someone who isn't part of the orders", () => {
    expect(groupOrders(orders, "stranger")).toEqual({ sold: [], bought: [], past: [] });
  });

  it("hides unfinished payment_pending checkouts from the seller while keeping them visible to the buyer", () => {
    const pendingOrders = [
      order("sell-unpaid", other, me, "payment_pending"),
      order("buy-unpaid", me, other, "payment_pending"),
    ];
    expect(ids(groupOrders(pendingOrders, me).sold)).toEqual([]);
    expect(ids(groupOrders(pendingOrders, me).bought)).toEqual(["buy-unpaid"]);
  });
});

describe("hasPickupDetails", () => {
  it("recognizes structured pickup details and legacy pickup references", () => {
    expect(hasPickupDetails({})).toBe(false);
    expect(hasPickupDetails({ pickupReference: "   " })).toBe(false);
    expect(hasPickupDetails({ pickupReference: "Sam #123" })).toBe(true);
    expect(hasPickupDetails({ pickupDetails: { orderNumber: "4821", name: "Sam" } })).toBe(true);
  });
});

describe("orderRole", () => {
  it("says whether the user sold or bought the order", () => {
    expect(orderRole(order("a", other, me, "confirmed"), me)).toBe("sold");
    expect(orderRole(order("b", me, other, "confirmed"), me)).toBe("bought");
  });
});

describe("isDeclineReason", () => {
  it("accepts only the reasons the database allows", () => {
    expect(isDeclineReason("over_budget")).toBe(true);
    expect(isDeclineReason("other")).toBe(true);
    expect(isDeclineReason("rude")).toBe(false);
    expect(isDeclineReason(null)).toBe(false);
  });
});

describe("isChatOpen", () => {
  it("lets the buyer and seller message only after the seller accepts", () => {
    expect(isChatOpen("confirmed")).toBe(true);
    expect(isChatOpen("awaiting_seller")).toBe(false);
    expect(isChatOpen("completed")).toBe(false);
    expect(isChatOpen("declined")).toBe(false);
  });
});
