"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getStripeClient } from "@/lib/stripe/server";
import { ensureCheckout, finishPaymentOperation, getPayment, paymentRpc, reconcileCheckout, type PaymentSession } from "@/lib/stripe/payments";

export type PaymentResult = { url?: string; error?: string; success?: boolean };
const paymentInput = z.discriminatedUnion("purpose", [
  z.object({ purpose: z.literal("deposit"), requestId: z.uuid(), amountInCents: z.number().int().min(500).max(10000) }),
  z.object({ purpose: z.literal("purchase"), requestId: z.uuid(), listingId: z.uuid(), pickupAt: z.iso.datetime({ offset: true }),
    orderDetails: z.string().trim().min(1).max(300), method: z.enum(["card", "wallet"]) }),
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
    return { url: op.purpose === "deposit" ? "/balance" : "/orders" };
  }
  if (op.status !== "pending") throw new Error("This payment cannot be resumed");
  const checkout = await ensureCheckout(op);
  if (checkout.status === "open" && checkout.url) return { url: checkout.url };
  await reconcileCheckout(checkout.id);
  refreshPages();
  return { url: `/payments/return?payment=${op.id}` };
}

export async function startPayment(input: unknown): Promise<PaymentResult> {
  const parsed = paymentInput.safeParse(input);
  if (!parsed.success) return { error: "Check the payment amount, pickup time, and order details." };
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "Sign in with your school email to continue." };
    const value = parsed.data;
    if (value.purpose === "deposit" || value.method === "card") getStripeClient();
    const op = await paymentRpc<PaymentSession>("payment_reserve", {
      p_id: value.requestId, p_user: user.id,
      p_method: value.purpose === "deposit" ? "card" : value.method,
      p_listing: value.purpose === "purchase" ? value.listingId : null,
      p_pickup: value.purpose === "purchase" ? value.pickupAt : null,
      p_details: value.purpose === "purchase" ? value.orderDetails : null,
      p_amount: value.purpose === "deposit" ? value.amountInCents : null,
    });
    return await continuePayment(op);
  } catch (error) {
    console.error("Payment start failed", error instanceof Error ? error.message : "Unknown error");
    return { error: "Couldn't start checkout. The listing may be reserved, your balance may be too low, or payments may need setup. Retry, or check Orders to resume an existing purchase." };
  }
}

export async function resumePayment(id: string): Promise<PaymentResult> {
  try { return await continuePayment(await ownedPayment(id)); }
  catch { return { error: "Couldn't resume payment. Try refreshing its status or cancel this attempt." }; }
}

export async function refreshPayment(id: string): Promise<PaymentResult> {
  try {
    const op = await ownedPayment(id);
    if (op.checkout_id) await reconcileCheckout(op.checkout_id);
    await finishPaymentOperation(await getPayment(op.id));
    refreshPages();
    return { success: true };
  } catch { return { error: "Payment status is still updating. Please try again shortly." }; }
}

export async function cancelPayment(id: string): Promise<PaymentResult> {
  try {
    const op = await ownedPayment(id);
    const next = await paymentRpc<PaymentSession>("payment_cancel_request", { p_id: op.id, p_user: op.user_id });
    await finishPaymentOperation(next);
    refreshPages();
    return { success: true };
  } catch { return { error: "Couldn't cancel yet. Refresh the status and retry; completed payments cannot be cancelled here." }; }
}

export async function updateOrder(input: unknown): Promise<PaymentResult> {
  const parsed = z.object({ orderId: z.uuid(), action: z.enum(["accept", "decline", "pickup", "complete", "cancel", "report"]),
    note: z.string().max(200).default(""), reason: z.enum(["over_budget", "item_unavailable", "unclear", "other"]).optional() }).safeParse(input);
  if (!parsed.success) return { error: "Check your order details and try again." };
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "Sign in to continue." };
    const value = parsed.data;
    const op = await paymentRpc<PaymentSession>("payment_order_action", {
      p_user: user.id, p_order: value.orderId, p_action: value.action, p_note: value.note, p_reason: value.reason ?? null,
    });
    await finishPaymentOperation(op);
    refreshPages();
    return { success: true };
  } catch (error) {
    console.error("Order update failed", error instanceof Error ? error.message : "Unknown error");
    return { error: "Couldn't finish that action. Refresh and retry. Pickup can only be confirmed at pickup time, after the seller provides the order details." };
  }
}
