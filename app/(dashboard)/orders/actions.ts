"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { insertMessage, savePickupDetails } from "@/lib/data/order-chat";
import { respondToOrder } from "@/lib/data/orders";
import {
  CHAT_MESSAGE_MAX_LENGTH,
  type ChatMessage,
  DECLINE_NOTE_MAX_LENGTH,
  isDeclineReason,
  PICKUP_DETAIL_MAX_LENGTH,
} from "@/lib/orders";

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

export type ChatActionResult = { message: ChatMessage; error?: undefined } | { message?: undefined; error: string };

const chatClosed = "The chat for this order is closed. Refresh the page.";
const chatFailed = "Your message couldn't be sent. Please try again.";

/** Sends a chat message. The database checks the sender is the order's buyer or seller. */
export async function sendChatMessage(orderId: string, body: string): Promise<ChatActionResult> {
  const senderId = await getCurrentUserId();
  if (!senderId) return { error: "Sign in again to send messages." };

  const text = body.trim();
  if (!text) return { error: "Type a message first." };
  if (text.length > CHAT_MESSAGE_MAX_LENGTH) {
    return { error: `Keep messages under ${CHAT_MESSAGE_MAX_LENGTH} characters.` };
  }

  const result = await insertMessage(senderId, orderId, text);
  if (!result.ok) return { error: result.reason === "closed" ? chatClosed : chatFailed };
  return { message: result.value };
}

/** The seller sends the GrubHub order number and the name on the order. */
export async function sendPickupDetails(orderId: string, orderNumber: string, name: string): Promise<ChatActionResult> {
  const sellerId = await getCurrentUserId();
  if (!sellerId) return { error: "Sign in again to send the order details." };

  const details = { orderNumber: orderNumber.trim().replace(/^#/, ""), name: name.trim() };
  if (!details.orderNumber || !details.name) return { error: "Fill in both the order number and the name." };
  if (details.orderNumber.length > PICKUP_DETAIL_MAX_LENGTH || details.name.length > PICKUP_DETAIL_MAX_LENGTH) {
    return { error: `Keep each field under ${PICKUP_DETAIL_MAX_LENGTH} characters.` };
  }

  const result = await savePickupDetails(sellerId, orderId, details);
  if (!result.ok) return { error: result.reason === "closed" ? chatClosed : chatFailed };

  revalidatePath("/orders");
  return { message: result.value };
}
