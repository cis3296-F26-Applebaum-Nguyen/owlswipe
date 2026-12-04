import { describe, expect, it } from "vitest";

import { groupOrders, isDeclineReason, type OrderRequest, type OrderStatus } from "@/lib/orders";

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

  it("puts open orders on the user's listings under selling", () => {
    expect(ids(groupOrders(orders, me).selling)).toEqual(["sell-new", "sell-accepted"]);
  });

  it("splits the user's purchases into in progress and past", () => {
    const { buying, pastPurchases } = groupOrders(orders, me);
    expect(ids(buying)).toEqual(["buy-new", "buy-accepted"]);
    expect(ids(pastPurchases)).toEqual(["buy-declined", "buy-done", "buy-cancelled"]);
  });

  it("shows nothing for someone who isn't part of the orders", () => {
    expect(groupOrders(orders, "stranger")).toEqual({ selling: [], buying: [], pastPurchases: [] });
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
