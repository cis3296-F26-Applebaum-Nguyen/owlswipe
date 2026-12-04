import { getStripeClient } from "@/lib/stripe/server";
import { getServerEnv } from "@/lib/env/server";
import { reconcileCheckout, reconcileIntent, reconcileRefund } from "@/lib/stripe/payments";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "Missing signature" }, { status: 400 });
  let event;
  try {
    event = getStripeClient().webhooks.constructEvent(await request.text(), signature, getServerEnv().STRIPE_WEBHOOK_SECRET);
  } catch {
    return Response.json({ error: "Invalid webhook signature or configuration" }, { status: 400 });
  }
  if (event.livemode) return Response.json({ error: "Live payments are disabled" }, { status: 400 });
  try {
    switch (event.type) {
      case "charge.refunded":
        await reconcileRefund(event.data.object.id);
        break;
      case "checkout.session.completed":
      case "checkout.session.expired":
      case "checkout.session.async_payment_succeeded":
        await reconcileCheckout(event.data.object.id);
        break;
      case "payment_intent.amount_capturable_updated":
      case "payment_intent.succeeded":
      case "payment_intent.canceled":
        await reconcileIntent(event.data.object.id);
        break;
    }
    return Response.json({ received: true });
  } catch (error) {
    console.error("Stripe reconciliation failed", error instanceof Error ? error.message : "Unknown error");
    // Stripe must retry if the DB or its API is unavailable.
    return Response.json({ error: "Payment processing will be retried" }, { status: 500 });
  }
}
