import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import {
  ensureCheckout,
  EXPIRED_AUTHORIZATION_ERROR,
  finishPaymentOperation,
  paymentRpc,
  reconcileIntent,
  validateIntent,
  type PaymentSession,
} from "@/lib/stripe/payments";

const mocks = vi.hoisted(() => ({ create: vi.fn(), retrieve: vi.fn(), rpc: vi.fn(), single: vi.fn(), checkout: vi.fn(), expire: vi.fn(), capture: vi.fn(), cancel: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env/server", () => ({ getServerEnv: () => ({ APP_URL: "http://localhost:3000" }) }));
vi.mock("@/lib/stripe/server", () => ({ getStripeClient: () => ({
  checkout: { sessions: { create: mocks.create, retrieve: mocks.checkout, expire: mocks.expire } },
  paymentIntents: { retrieve: mocks.retrieve, capture: mocks.capture, cancel: mocks.cancel },
}) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: mocks.rpc,
  from: () => ({ select: () => ({ eq: () => ({ single: mocks.single }) }) }),
}) }));

const op: PaymentSession = {
  id: "00000000-0000-4000-8000-000000000001", user_id: "buyer", order_id: "order", purpose: "purchase", method: "card",
  amount_in_cents: 700, status: "pending", checkout_id: null, intent_id: null,
  created_at: "2026-12-03T15:00:00Z", expires_at: "2026-12-03T16:00:00Z",
};
const intent = { id: "pi_test", metadata: { owlswipe_payment: op.id }, livemode: false, currency: "usd", amount: 700,
  amount_capturable: 700, amount_received: 700, capture_method: "manual", status: "requires_capture" } as unknown as Stripe.PaymentIntent;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  mocks.create.mockResolvedValue({ id: "cs_test", livemode: false, url: "https://checkout.stripe.com/test" });
  mocks.retrieve.mockResolvedValue(intent);
  mocks.single.mockResolvedValue({ data: op, error: null });
  mocks.checkout.mockReset();
  mocks.expire.mockResolvedValue({});
  mocks.capture.mockResolvedValue({});
  mocks.cancel.mockResolvedValue({});
});

describe("Stripe payment orchestration", () => {
  it("unwraps PostgREST's composite-row response for payment operations", async () => {
    mocks.rpc.mockResolvedValue({ data: [op], error: null });
    expect(await paymentRpc("payment_reserve", {})).toEqual(op);
  });

  it("rejects an empty operation response instead of continuing with undefined payment data", async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    await expect(paymentRpc("payment_reserve", {})).rejects.toThrow(/Unexpected payment operation/);
  });

  it("retries capture with the same operation key and doesn't charge an already captured intent again", async () => {
    const capturing = { ...op, status: "capturing" as const, intent_id: intent.id };
    mocks.retrieve.mockResolvedValueOnce(intent).mockResolvedValue({ ...intent, status: "succeeded" });
    mocks.single.mockResolvedValue({ data: capturing, error: null });
    await finishPaymentOperation(capturing);
    await finishPaymentOperation(capturing);
    expect(mocks.capture).toHaveBeenCalledExactlyOnceWith(intent.id, { amount_to_capture: 700 }, { idempotencyKey: `capture:${op.id}` });
  });

  it("expires an incomplete checkout without directly cancelling its intent", async () => {
    mocks.checkout.mockResolvedValueOnce({ status: "open", id: "cs_test" })
      .mockResolvedValue({ status: "expired", id: "cs_test", payment_intent: intent.id });
    mocks.retrieve.mockResolvedValue({ ...intent, status: "requires_payment_method" });
    await finishPaymentOperation({ ...op, status: "cancelling", checkout_id: "cs_test" });
    expect(mocks.expire).toHaveBeenCalledWith("cs_test");
    expect(mocks.cancel).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith("payment_sync", expect.objectContaining({ p_state: "cancelled" }));
  });

  it("cancels a completed checkout's authorization with a stable key", async () => {
    mocks.checkout.mockResolvedValue({ id: "cs_test", status: "complete", payment_intent: intent.id });
    mocks.retrieve.mockResolvedValueOnce(intent).mockResolvedValue({ ...intent, status: "canceled" });
    await finishPaymentOperation({ ...op, status: "cancelling", checkout_id: "cs_test" });
    expect(mocks.cancel).toHaveBeenCalledWith(intent.id, {}, { idempotencyKey: `cancel:${op.id}` });
    expect(mocks.rpc).toHaveBeenCalledWith("payment_sync", expect.objectContaining({ p_state: "cancelled" }));
  });

  it("doesn't report a processing deposit as cancelled", async () => {
    mocks.checkout.mockResolvedValue({ id: "cs_test", status: "complete", payment_intent: intent.id });
    mocks.retrieve.mockResolvedValue({ ...intent, capture_method: "automatic", status: "processing" });
    await expect(finishPaymentOperation({ ...op, purpose: "deposit", status: "cancelling", checkout_id: "cs_test" })).rejects.toThrow(/still processing/);
    expect(mocks.cancel).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("creates card-only hosted checkout with server-side amounts and stable idempotency", async () => {
    await ensureCheckout(op); await ensureCheckout(op);
    const [params, options] = mocks.create.mock.calls[0];
    expect(params.managed_payments).toEqual({ enabled: false });
    expect(params.allowed_payment_method_types).toEqual(["card"]);
    expect(params.payment_intent_data.capture_method).toBe("manual");
    expect(params.line_items[0].price_data.unit_amount).toBe(700);
    expect(params.success_url).toBe(`http://localhost:3000/payments/return?payment=${op.id}`);
    expect(options.idempotencyKey).toBe(`checkout:${op.id}`);
    expect(mocks.create.mock.calls[1]).toEqual(mocks.create.mock.calls[0]);
    expect(mocks.rpc).toHaveBeenCalledWith("payment_bind_checkout", { p_id: op.id, p_checkout: "cs_test" });
  });

  it("uses automatic capture for wallet deposits", async () => {
    await ensureCheckout({ ...op, purpose: "deposit", order_id: null });
    expect(mocks.create.mock.calls[0][0].payment_intent_data.capture_method).toBe("automatic");
  });

  it.each([
    { livemode: true }, { currency: "eur" }, { amount: 1 }, { metadata: { owlswipe_payment: "wrong" } }, { capture_method: "automatic" },
  ])("rejects mismatched payment details %j", (changes) => {
    expect(() => validateIntent(op, { ...intent, ...changes } as Stripe.PaymentIntent)).toThrow(/does not match/);
  });

  it("retrieves current Stripe state rather than trusting a webhook snapshot", async () => {
    mocks.retrieve.mockResolvedValue({ ...intent, status: "canceled" });
    await reconcileIntent(intent.id);
    expect(mocks.retrieve).toHaveBeenCalledWith(intent.id);
    expect(mocks.rpc).toHaveBeenCalledWith("payment_sync", { p_id: op.id, p_intent: intent.id, p_state: "cancelled", p_amount: 700, p_currency: "usd" });
  });

  it("does not confirm funds on a failed or incomplete authorization", async () => {
    mocks.retrieve.mockResolvedValue({ ...intent, status: "requires_payment_method" });
    await reconcileIntent(intent.id);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("propagates a DB failure so the webhook can request a retry", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "Database unavailable" } });
    await expect(reconcileIntent(intent.id)).rejects.toThrow("Database unavailable");
  });

  it("reconciles and throws a clear error when a card authorization expired before capture", async () => {
    const capturing = { ...op, status: "capturing" as const, intent_id: intent.id };
    mocks.retrieve.mockResolvedValue({ ...intent, status: "canceled" });
    mocks.single.mockResolvedValue({ data: capturing, error: null });
    await expect(finishPaymentOperation(capturing)).rejects.toThrow(EXPIRED_AUTHORIZATION_ERROR);
    expect(mocks.capture).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith("payment_sync", expect.objectContaining({ p_state: "cancelled" }));
  });
});
