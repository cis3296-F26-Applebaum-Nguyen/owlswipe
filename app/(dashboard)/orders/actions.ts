"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { respondToOrder } from "@/lib/data/orders";
import { DECLINE_NOTE_MAX_LENGTH, isDeclineReason } from "@/lib/orders";

export type RespondState = { error?: string };

const failure = (reason: "not_found" | "failed"): RespondState => ({
  error:
    reason === "not_found"
      ? "This order was already handled or isn't yours. Refresh the page."
      : "Something went wrong. Please try again.",
});

/** The seller accepts an order. Only the order's seller can, and only while it's waiting. */
export async function acceptOrder(orderId: string): Promise<RespondState> {
  const sellerId = await getCurrentUserId();
  if (!sellerId) return { error: "Sign in again to respond to this order." };

  const result = await respondToOrder(sellerId, orderId, { accept: true });
  if (!result.ok) return failure(result.reason);

  revalidatePath("/orders");
  return {};
}

/** The seller declines an order with a reason and an optional note for the buyer. */
export async function declineOrder(orderId: string, reason: string, note: string): Promise<RespondState> {
  const sellerId = await getCurrentUserId();
  if (!sellerId) return { error: "Sign in again to respond to this order." };
  if (!isDeclineReason(reason)) return { error: "Pick a reason for declining." };

  const trimmed = note.trim();
  if (trimmed.length > DECLINE_NOTE_MAX_LENGTH) {
    return { error: `Keep the note under ${DECLINE_NOTE_MAX_LENGTH} characters.` };
  }

  const result = await respondToOrder(sellerId, orderId, { accept: false, reason, note: trimmed });
  if (!result.ok) return failure(result.reason);

  revalidatePath("/orders");
  revalidatePath("/marketplace", "layout");
  return {};
}
