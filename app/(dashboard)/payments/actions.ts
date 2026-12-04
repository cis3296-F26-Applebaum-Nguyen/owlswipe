"use server";

import { revalidatePath } from "next/cache";
import Stripe from "stripe";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getStripeClient } from "@/lib/stripe/server";
import {
  cancelUncreatedCheckout,
  ensureCheckout,
  EXPIRED_AUTHORIZATION_ERROR,
  EXPIRED_CHECKOUT_ERROR,
  finishPaymentOperation,
  getPayment,
  paymentRpc,
  reconcileCheckout,
  type PaymentSession,
} from "@/lib/stripe/payments";

export type PaymentResult = {
  url?: string;
  error?: string;
  success?: boolean;
  /** True when the client should generate a fresh requestId on the next attempt. */
  resetRequestId?: boolean;
};

const paymentInput = z.discriminatedUnion("purpose", [
  z.object({
    purpose: z.literal("deposit"),
    requestId: z.uuid(),
    amountInCents: z.number().int().min(500).max(10000),
  }),
  z.object({
    purpose: z.literal("purchase"),
    requestId: z.uuid(),
    listingId: z.uuid(),
    pickupAt: z.iso.datetime({ offset: true }),
    orderDetails: z.string().trim().min(1).max(300),
    method: z.enum(["card", "wallet"]),
  }),
]);

// Known user-safe messages raised by OwlSwipe's payment RPCs and orchestration.
const SAFE_START_ERRORS = new Set([
  "Configure a Stripe test secret key before starting payments",
  "Too many payment attempts. Try again later.",
  "Deposits must be between $5 and $100",
  "You cannot buy your own listing",
  "This listing is no longer available",
  "Choose an available pickup time",
  "Card checkout is available within four days of pickup",
  "Enter your order details",
  "Not enough wallet funds",
  "This payment cannot be resumed",
  EXPIRED_CHECKOUT_ERROR,
]);

const SAFE_ORDER_ERRORS = new Set([
  "Order not found",
  "This order cannot be accepted",
  "The pickup time has passed. Cancel this order to release payment.",
  "Enter the pickup name and order number",
  "Only the buyer can confirm pickup",
  "Confirm pickup after the seller supplies the pickup details at your pickup time",
  "Choose a decline reason",
  "Wait for the buyer to finish or cancel checkout",
  "This payment cannot be cancelled",
  "Report a problem with an accepted order instead",
  "Note is too long",
  "This order cannot be reported",
  "Payment cancellation is still processing",
  EXPIRED_AUTHORIZATION_ERROR,
]);

function refreshPages() {
  revalidatePath("/", "layout");
}

async function ownedPayment(id: string) {
  if (!z.uuid().safeParse(id).success) throw new Error("Invalid payment");
  const user = await getCurrentUser();
  if (!user) throw new Error("Sign in to continue");
  const op = await getPayment(id);
  if (op.user_id !== user.id) throw new Error("Payment not found");
  return op;
}

async function continuePayment(op: PaymentSession): Promise<PaymentResult> {
  if (op.method === "wallet" || op.status === "succeeded" || op.status === "authorized") {
    refreshPages();
    return { url: op.purpose === "deposit" ? "/balance" : "/orders?placed=1#bought" };
  }
  if (op.status !== "pending") throw new Error("This payment cannot be resumed");
  let checkout;
  try {
    checkout = await ensureCheckout(op);
  } catch (error) {
    if (error instanceof Stripe.errors.StripeInvalidRequestError && error.param === "expires_at" && !op.checkout_id) {
      await cancelUncreatedCheckout(op);
      refreshPages();
      throw new Error(EXPIRED_CHECKOUT_ERROR);
    }
    throw error;
  }
  if (checkout.status === "open" && checkout.url) return { url: checkout.url };
  await reconcileCheckout(checkout.id);
  refreshPages();
  return { url: `/payments/return?payment=${op.id}` };
}

export async function startPayment(input: unknown): Promise<PaymentResult> {
  const parsed = paymentInput.safeParse(input);
  if (!parsed.success) {
    return { error: "Check the payment amount, pickup time, and order details.", resetRequestId: true };
  }
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "Sign in with your school email to continue.", resetRequestId: true };
    const value = parsed.data;
    if (value.purpose === "deposit" || value.method === "card") getStripeClient();
    const op = await paymentRpc<PaymentSession>("payment_reserve", {
      p_id: value.requestId,
      p_user: user.id,
      p_method: value.purpose === "deposit" ? "card" : value.method,
      p_listing: value.purpose === "purchase" ? value.listingId : null,
      p_pickup: value.purpose === "purchase" ? value.pickupAt : null,
      p_details: value.purpose === "purchase" ? value.orderDetails : null,
      p_amount: value.purpose === "deposit" ? value.amountInCents : null,
    });
    return await continuePayment(op);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Payment start failed", message);
    if (SAFE_START_ERRORS.has(message)) {
      return { error: message, resetRequestId: true };
    }
    return {
      error:
        "Couldn't start checkout. The listing may be reserved, your balance may be too low, or payments may need setup. Retry, or check Orders to resume an existing purchase.",
    };
  }
}

export async function resumePayment(id: string): Promise<PaymentResult> {
  try {
    return await continuePayment(await ownedPayment(id));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === EXPIRED_CHECKOUT_ERROR || message === "This payment cannot be resumed") {
      return { error: message };
    }
    return { error: "Couldn't resume payment. Try refreshing its status or cancel this attempt." };
  }
}

export async function refreshPayment(id: string): Promise<PaymentResult> {
  try {
    const op = await ownedPayment(id);
    if (op.checkout_id) await reconcileCheckout(op.checkout_id);
    await finishPaymentOperation(await getPayment(op.id));
    refreshPages();
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === EXPIRED_AUTHORIZATION_ERROR) {
      refreshPages();
      return { error: message };
    }
    return { error: "Payment status is still updating. Please try again shortly." };
  }
}

export async function cancelPayment(id: string): Promise<PaymentResult> {
  try {
    const op = await ownedPayment(id);
    const next = await paymentRpc<PaymentSession>("payment_cancel_request", { p_id: op.id, p_user: op.user_id });
    await finishPaymentOperation(next);
    refreshPages();
    return { success: true };
  } catch {
    return { error: "Couldn't cancel yet. Refresh the status and retry; completed payments cannot be cancelled here." };
  }
}

export async function updateOrder(input: unknown): Promise<PaymentResult> {
  const parsed = z
    .object({
      orderId: z.uuid(),
      action: z.enum(["accept", "decline", "pickup", "complete", "cancel", "report"]),
      note: z.string().max(200).default(""),
      reason: z.enum(["over_budget", "item_unavailable", "unclear", "other"]).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { error: "Check your order details and try again." };
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "Sign in to continue." };
    const value = parsed.data;
    const op = await paymentRpc<PaymentSession>("payment_order_action", {
      p_user: user.id,
      p_order: value.orderId,
      p_action: value.action,
      p_note: value.note,
      p_reason: value.reason ?? null,
    });
    await finishPaymentOperation(op);
    refreshPages();
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Order update failed", message);
    if (SAFE_ORDER_ERRORS.has(message)) {
      if (message === EXPIRED_AUTHORIZATION_ERROR) refreshPages();
      return { error: message };
    }
    return {
      error: "Couldn't finish that action. Refresh and retry.",
    };
  }
}
