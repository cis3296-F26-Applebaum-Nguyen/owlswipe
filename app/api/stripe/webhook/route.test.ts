import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/stripe/webhook/route";

const mocks = vi.hoisted(() => ({ verify: vi.fn(), checkout: vi.fn(), intent: vi.fn(), refund: vi.fn() }));
vi.mock("@/lib/stripe/server", () => ({ getStripeClient: () => ({ webhooks: { constructEvent: mocks.verify } }) }));
vi.mock("@/lib/env/server", () => ({ getServerEnv: () => ({ STRIPE_WEBHOOK_SECRET: "whsec_test" }) }));
vi.mock("@/lib/stripe/payments", () => ({ reconcileCheckout: mocks.checkout, reconcileIntent: mocks.intent, reconcileRefund: mocks.refund }));
beforeEach(() => { vi.resetAllMocks(); });
function request(signature = "signed") { return new Request("http://localhost:3000/api/stripe/webhook", { method: "POST", headers: signature ? { "stripe-signature": signature } : {}, body: '{ "raw": true }' }); }

it("rejects unsigned requests without processing anything", async () => {
  expect((await POST(request(""))).status).toBe(400);
  expect(mocks.verify).not.toHaveBeenCalled();
});
it("checks the raw body signature before processing", async () => {
  mocks.verify.mockImplementation(() => { throw new Error("Bad signature"); });
  expect((await POST(request())).status).toBe(400);
  expect(mocks.verify).toHaveBeenCalledWith('{ "raw": true }', "signed", "whsec_test");
  expect(mocks.checkout).not.toHaveBeenCalled();
});
it("rejects live-mode events", async () => {
  mocks.verify.mockReturnValue({ livemode: true });
  expect((await POST(request())).status).toBe(400);
});
it("reconciles checkout confirmations", async () => {
  mocks.verify.mockReturnValue({ livemode: false, type: "checkout.session.completed", data: { object: { id: "cs_test" } } });
  expect((await POST(request())).status).toBe(200);
  expect(mocks.checkout).toHaveBeenCalledWith("cs_test");
});
it("returns a retryable error if fulfillment fails", async () => {
  const log = vi.spyOn(console,"error").mockImplementation(() => {});
  mocks.verify.mockReturnValue({ livemode: false, type: "payment_intent.succeeded", data: { object: { id: "pi_test" } } });
  mocks.intent.mockRejectedValue(new Error("Database unavailable"));
  expect((await POST(request())).status).toBe(500);
  log.mockRestore();
});
