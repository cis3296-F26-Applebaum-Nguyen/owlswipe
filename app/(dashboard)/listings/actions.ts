"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { cancelSellerListing, updateSellerListing } from "@/lib/data/listings";
import { type ListingFieldErrors, validateListingDraft } from "@/lib/listings";

export type UpdateListingResult =
  | { ok: true }
  | { ok: false; errors?: ListingFieldErrors; message?: string };

export type DeleteListingResult = { ok: true } | { ok: false; message: string };

function refreshListingPages() {
  revalidatePath("/orders");
  revalidatePath("/marketplace", "layout");
  revalidatePath("/listings/new");
  revalidatePath("/");
}

/** Edits one of the signed-in seller's still-available listings. */
export async function updateListing(input: {
  listingId: string;
  restaurant: string;
  swipes: string;
  day: string;
  from: string;
  until: string;
  price: string;
}): Promise<UpdateListingResult> {
  const sellerId = await getCurrentUserId();
  if (!sellerId) {
    return { ok: false, message: "Sign in with your school email to edit a listing." };
  }

  const parsed = validateListingDraft({
    restaurant: input.restaurant,
    swipes: input.swipes,
    day: input.day,
    from: input.from,
    until: input.until,
    price: input.price,
  });
  if (!parsed.success) {
    return { ok: false, errors: parsed.errors };
  }

  const result = await updateSellerListing(sellerId, input.listingId, parsed.listing);
  if (!result.ok) {
    return {
      ok: false,
      message:
        result.reason === "not_found"
          ? "This listing was already sold or removed. Refresh the page."
          : "Your changes couldn't be saved. Please try again.",
    };
  }

  refreshListingPages();
  return { ok: true };
}

/** Removes one of the signed-in seller's still-available listings (marks it cancelled). */
export async function deleteListing(listingId: string): Promise<DeleteListingResult> {
  const sellerId = await getCurrentUserId();
  if (!sellerId) {
    return { ok: false, message: "Sign in with your school email to remove a listing." };
  }

  const result = await cancelSellerListing(sellerId, listingId);
  if (!result.ok) {
    return {
      ok: false,
      message:
        result.reason === "not_found"
          ? "This listing was already sold or removed. Refresh the page."
          : "This listing couldn't be removed. Please try again.",
    };
  }

  refreshListingPages();
  return { ok: true };
}
