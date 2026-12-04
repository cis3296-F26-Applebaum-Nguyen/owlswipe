import "server-only";

import Stripe from "stripe";
import { getStripeClient } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerEnv } from "@/lib/env/server";

export type PaymentSession = {
  id: string;
  user_id: string;
  order_id: string | null;
  purpose: "deposit" | "purchase";
  method: "card" | "wallet";
  amount_in_cents: number;
  status: "pending" | "authorized" | "capturing" | "succeeded" | "cancelling" | "cancelled";
  checkout_id: string | null;
  intent_id: string | null;
  created_at: string;
  expires_at: string;
};

export const EXPIRED_AUTHORIZATION_ERROR =
  "Your card authorization expired before pickup was confirmed, so this order was cancelled and no charge was made.";

export const EXPIRED_CHECKOUT_ERROR =
  "This checkout session expired before it could be opened. Start a new payment instead.";

export async function paymentRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await createAdminClient().rpc(name, args);
  if (error) throw new Error(error.message);
  // PostgREST represents a composite row return as a one-element array.
  if (Array.isArray(data)) {
    if (data.length !== 1) throw new Error("Unexpected payment operation response");
    return data[0] as T;
  }
  return data as T;
}

export async function getPayment(id: string) {
  const { data, error } = await createAdminClient().from("payment_sessions").select("*").eq("id", id).single();
  if (error) throw new Error("Payment not found");
  return data as PaymentSession;
}

export async function ensureCheckout(op: PaymentSession) {
  const stripe = getStripeClient();
  if (op.checkout_id) return stripe.checkout.sessions.retrieve(op.checkout_id);
  // All parameters stay constant across retries, including after an API timeout.
  const base = new URL(getServerEnv().APP_URL).origin;
  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      managed_payments: { enabled: false },
      allowed_payment_method_types: ["card"],
      client_reference_id: op.id,
      metadata: { owlswipe_payment: op.id },
      payment_intent_data: {
        capture_method: op.purpose === "purchase" ? "manual" : "automatic",
        metadata: { owlswipe_payment: op.id },
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: op.amount_in_cents,
            product_data: {
              name: op.purpose === "deposit" ? "OwlSwipe wallet deposit (test)" : "OwlSwipe meal swipe (test)",
            },
          },
        },
      ],
      expires_at: Math.floor(new Date(op.expires_at).getTime() / 1000),
      success_url: `${base}/payments/return?payment=${op.id}`,
      cancel_url: `${base}/payments/return?payment=${op.id}&cancelled=1`,
    },
    { idempotencyKey: `checkout:${op.id}` },
  );
  if (session.livemode) throw new Error("Live payments are disabled");
  await paymentRpc("payment_bind_checkout", { p_id: op.id, p_checkout: session.id });
  return session;
}

export async function cancelUncreatedCheckout(op: PaymentSession) {
  await sync(op, null, "cancelled");
}

async function sync(op: PaymentSession, intentId: string | null, state: string) {
  await paymentRpc("payment_sync", {
    p_id: op.id,
    p_intent: intentId,
    p_state: state,
    p_amount: op.amount_in_cents,
    p_currency: "usd",
  });
}

export function validateIntent(op: PaymentSession, intent: Stripe.PaymentIntent) {
  if (
    intent.livemode ||
    intent.currency !== "usd" ||
    intent.amount !== op.amount_in_cents ||
    intent.metadata.owlswipe_payment !== op.id ||
    (op.intent_id && op.intent_id !== intent.id) ||
    (op.purpose === "purchase" && intent.capture_method !== "manual")
  ) {
    throw new Error("Stripe payment does not match the expected operation");
  }
}

export async function reconcileIntent(intentId: string) {
  const stripe = getStripeClient();
  // Fetch current state: duplicate and out-of-order events cannot roll it back.
  const intent = await stripe.paymentIntents.retrieve(intentId);
  const id = intent.metadata.owlswipe_payment;
  if (!id) return;
  const op = await getPayment(id);
  validateIntent(op, intent);
  if (intent.status === "requires_capture") {
    if (intent.amount_capturable !== op.amount_in_cents) throw new Error("Unexpected authorized amount");
    await sync(op, intent.id, "authorized");
    const updated = await getPayment(op.id);
    if (updated.status === "cancelling") await finishPaymentOperation(updated);
  } else if (intent.status === "succeeded") {
    if (intent.amount_received !== op.amount_in_cents) throw new Error("Unexpected captured amount");
    await sync(op, intent.id, "succeeded");
  } else if (intent.status === "canceled") {
    await sync(op, intent.id, "cancelled");
  }
}

export async function reconcileCheckout(checkoutId: string) {
  const session = await getStripeClient().checkout.sessions.retrieve(checkoutId);
  const id = session.metadata?.owlswipe_payment;
  if (!id) return;
  const op = await getPayment(id);
  if (
    session.livemode ||
    session.client_reference_id !== op.id ||
    session.currency !== "usd" ||
    session.amount_total !== op.amount_in_cents ||
    (op.checkout_id && op.checkout_id !== session.id)
  ) {
    throw new Error("Checkout does not match the expected operation");
  }
  await paymentRpc("payment_bind_checkout", { p_id: op.id, p_checkout: session.id });
  const intentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (intentId) await reconcileIntent(intentId);
  if (session.status === "expired") await sync(op, intentId ?? null, "cancelled");
}

export async function reconcileRefund(chargeId: string) {
  const stripe = getStripeClient();
  const charge = await stripe.charges.retrieve(chargeId);
  const intentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  if (!intentId) return;
  const intent = await stripe.paymentIntents.retrieve(intentId);
  if (!intent.metadata.owlswipe_payment) return;
  const op = await getPayment(intent.metadata.owlswipe_payment);
  validateIntent(op, intent);
  if (charge.livemode || charge.currency !== "usd" || charge.amount !== op.amount_in_cents) {
    throw new Error("Refund mismatch");
  }
  await reconcileIntent(intent.id);
  await paymentRpc("payment_refund", { p_id: op.id, p_intent: intent.id, p_refunded: charge.amount_refunded });
}

/** Retryable saga: the DB records the user's decision before contacting Stripe. */
export async function finishPaymentOperation(op: PaymentSession) {
  if (op.method === "wallet") return;
  const stripe = getStripeClient();

  if (op.status === "capturing") {
    if (!op.intent_id) throw new Error("Payment authorization is not ready");
    const intent = await stripe.paymentIntents.retrieve(op.intent_id);
    validateIntent(op, intent);
    if (intent.status === "canceled") {
      await reconcileIntent(intent.id);
      throw new Error(EXPIRED_AUTHORIZATION_ERROR);
    }
    if (intent.status === "requires_capture") {
      try {
        await stripe.paymentIntents.capture(
          intent.id,
          { amount_to_capture: op.amount_in_cents },
          { idempotencyKey: `capture:${op.id}` },
        );
      } catch (error) {
        const latest = await stripe.paymentIntents.retrieve(intent.id);
        validateIntent(op, latest);
        if (latest.status === "canceled") {
          await reconcileIntent(latest.id);
          throw new Error(EXPIRED_AUTHORIZATION_ERROR);
        }
        throw error;
      }
    }
    await reconcileIntent(intent.id);
  } else if (op.status === "cancelling") {
    let checkout;
    try {
      checkout = await ensureCheckout(op);
    } catch (error) {
      // A never-created checkout can safely expire once Stripe refuses its fixed expiry.
      if (error instanceof Stripe.errors.StripeInvalidRequestError && error.param === "expires_at") {
        await sync(op, null, "cancelled");
        return;
      }
      throw error;
    }
    if (checkout.status === "open") {
      // If checkout completes concurrently this throws; retry re-reads its current state.
      await stripe.checkout.sessions.expire(checkout.id);
    }
    const latest = await stripe.checkout.sessions.retrieve(checkout.id);
    const intentId = typeof latest.payment_intent === "string" ? latest.payment_intent : latest.payment_intent?.id;
    if (intentId) {
      const intent = await stripe.paymentIntents.retrieve(intentId);
      validateIntent(op, intent);
      if (op.purpose === "deposit" && intent.status === "succeeded") {
        await reconcileIntent(intentId);
        return;
      }
      if (intent.status === "requires_capture") {
        await stripe.paymentIntents.cancel(intentId, {}, { idempotencyKey: `cancel:${op.id}` });
      } else if (intent.status !== "canceled") {
        // Checkout owns incomplete/processing intents. Only expire its session;
        // never try to cancel those intents directly or declare their funds released.
        if (latest.status === "expired" && intent.status !== "processing" && intent.status !== "succeeded") {
          await sync(op, intentId, "cancelled");
          return;
        }
        throw new Error("Payment cancellation is still processing");
      }
      await reconcileIntent(intentId);
    } else if (latest.status === "expired") {
      await sync(op, null, "cancelled");
    } else {
      throw new Error("Payment cancellation is still processing");
    }
  }
}
