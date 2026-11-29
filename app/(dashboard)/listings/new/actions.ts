"use server";

import { type CreateListingState, validateListingDraft } from "@/lib/listings";

const fields = ["restaurant", "swipes", "day", "from", "until", "price"] as const;

export async function createListing(
  _previous: CreateListingState,
  formData: FormData,
): Promise<CreateListingState> {
  const input = Object.fromEntries(fields.map((field) => [field, formData.get(field)]));
  const result = validateListingDraft(input);

  if (!result.success) return { status: "error", errors: result.errors };

  // TODO(database): Once auth is in, require a signed-in, verified student and insert the
  // listing with the service-role client (the browser can't write listings under RLS).
  // The listings table still needs the window/bundle columns this form uses (see the
  // PR #28 vs. schema note), so nothing is saved yet.
  return { status: "success", listing: result.listing };
}
