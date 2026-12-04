import { beforeEach, describe, expect, it, vi } from "vitest";
import { startPayment, resumePayment, updateOrder } from "@/app/(dashboard)/payments/actions";

const mocks = vi.hoisted(() => ({ user: vi.fn(), rpc: vi.fn(), get: vi.fn(), checkout: vi.fn(), finish: vi.fn(), stripe: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/stripe/server", () => ({ getStripeClient: mocks.stripe }));
vi.mock("@/lib/stripe/payments", () => ({
  cancelUncreatedCheckout: vi.fn(),
  EXPIRED_AUTHORIZATION_ERROR: "Your card authorization expired before pickup was confirmed, so this order was cancelled and no charge was made.",
  EXPIRED_CHECKOUT_ERROR: "This checkout session expired before it could be opened. Start a new payment instead.",
  paymentRpc: mocks.rpc,
  getPayment: mocks.get,
  ensureCheckout: mocks.checkout,
  finishPaymentOperation: mocks.finish,
  reconcileCheckout: vi.fn(),
}));
const id = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.mockResolvedValue({ id: "verified-user", email: "student@temple.edu" });
  mocks.rpc.mockResolvedValue({ id, method: "wallet", purpose: "purchase", status: "authorized" });
});

describe("payment server actions", () => {
  it("rejects an invalid deposit before calling the database or Stripe", async () => {
    expect((await startPayment({ purpose: "deposit", requestId: id, amountInCents: 1 })).error).toBeDefined();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.stripe).not.toHaveBeenCalled();
  });
  it("requires authentication before creating a payment", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await startPayment({ purpose: "deposit", requestId: id, amountInCents: 1000 })).error).toMatch(/Sign in/);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("uses the authenticated buyer and never a submitted price or user ID for purchases", async () => {
    await startPayment({ purpose: "purchase", requestId: id, listingId: id, pickupAt: "2026-12-04T15:00:00Z", orderDetails: "Lunch", method: "wallet", userId: "attacker", amountInCents: 1 });
    expect(mocks.rpc).toHaveBeenCalledWith("payment_reserve", expect.objectContaining({ p_user: "verified-user", p_amount: null, p_method: "wallet" }));
    expect(mocks.stripe).not.toHaveBeenCalled();
  });
  it("doesn't let another user resume a payment", async () => {
    mocks.get.mockResolvedValue({ id, user_id: "someone-else" });
    expect((await resumePayment(id)).error).toBeDefined();
    expect(mocks.checkout).not.toHaveBeenCalled();
  });
  it("passes the verified actor to the database for order authorization", async () => {
    await updateOrder({ orderId: id, action: "accept", userId: "attacker" });
    expect(mocks.rpc).toHaveBeenCalledWith("payment_order_action", expect.objectContaining({ p_user: "verified-user", p_order: id, p_action: "accept" }));
  });
  it("surfaces known user-safe errors from payment reservation and resets requestId", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.rpc.mockRejectedValue(new Error("Card checkout is available within four days of pickup"));
    const result = await startPayment({ purpose: "purchase", requestId: id, listingId: id, pickupAt: "2026-12-10T15:00:00Z", orderDetails: "Lunch", method: "card" });
    expect(result).toEqual({ error: "Card checkout is available within four days of pickup", resetRequestId: true });
    log.mockRestore();
  });
  it("surfaces specific seller errors instead of a buyer pickup message", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.rpc.mockRejectedValue(new Error("The pickup time has passed. Cancel this order to release payment."));
    const result = await updateOrder({ orderId: id, action: "accept" });
    expect(result).toEqual({ error: "The pickup time has passed. Cancel this order to release payment." });
    log.mockRestore();
  });
});
