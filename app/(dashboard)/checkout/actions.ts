"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { getListing } from "@/lib/data/listings";
import { insertOrder } from "@/lib/data/orders";
import { findPickupSlot, orderBudget, parseOrderDetails } from "@/lib/marketplace";

export type PlaceOrderState = { error?: string };

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * Places the order from the checkout page. Everything is checked again here, since the form
 * can be edited: the buyer is the signed-in user, the listing is still on sale and isn't
 * theirs, the slot is still bookable, and the budget comes from the slot, not the form.
 */
export async function placeOrder(_previous: PlaceOrderState, formData: FormData): Promise<PlaceOrderState> {
  const buyerId = await getCurrentUserId();
  if (!buyerId) return { error: "Sign in with your school email to buy swipes." };

  // getListing only returns listings that are on sale and not the buyer's own.
  const listing = await getListing(text(formData, "listingId"));
  if (!listing) return { error: "This listing isn't available anymore." };

  const slot = findPickupSlot(listing, text(formData, "pickup"));
  if (!slot) return { error: "That pickup time isn't available anymore. Go back and pick another one." };

  const orderDetails = parseOrderDetails(text(formData, "order"));
  if (!orderDetails) return { error: "Tell the seller what you want to order." };

  const result = await insertOrder({
    listingId: listing.id,
    buyerId,
    pickupAt: slot.toISOString(),
    orderDetails,
    budgetInCents: orderBudget(listing, slot).totalInCents,
  });

  if (!result.ok) {
    return {
      error:
        result.reason === "failed"
          ? "Your order couldn't be placed. Please try again."
          : "Someone just bought this listing. Pick another one from the marketplace.",
    };
  }

  revalidatePath("/orders");
  revalidatePath("/marketplace", "layout");
  redirect("/orders?placed=1#your-purchases" as Route);
}
