"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { insertListing } from "@/lib/data/listings";
import { type CreateListingState, validateListingDraft } from "@/lib/listings";

const fields = ["restaurant", "swipes", "day", "from", "until", "price"] as const;

export async function createListing(
  _previous: CreateListingState,
  formData: FormData,
): Promise<CreateListingState> {
  // The seller is always the signed-in user, never a value from the form.
  const sellerId = await getCurrentUserId();
  if (!sellerId) {
    return { status: "error", errors: {}, message: "Sign in with your school email to post a listing." };
  }

  const input = Object.fromEntries(fields.map((field) => [field, formData.get(field)]));
  const result = validateListingDraft(input);
  if (!result.success) return { status: "error", errors: result.errors };

  try {
    const listing = await insertListing(sellerId, result.listing);
    revalidatePath("/orders");
    revalidatePath("/marketplace", "layout");
    revalidatePath("/listings/new");
    revalidatePath("/");
    return { status: "success", listing };
  } catch (error) {
    console.error(error);
    return { status: "error", errors: {}, message: "Your listing couldn't be saved. Please try again." };
  }
}
