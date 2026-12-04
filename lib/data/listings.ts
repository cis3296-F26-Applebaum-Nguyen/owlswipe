import "server-only";

import { getCurrentUserId } from "@/lib/auth/current-user";
import type { NewListing } from "@/lib/listings";
import {
  LISTING_ROW_COLUMNS,
  type ListingRow,
  listingFromRow,
  type MarketplaceListing,
  type MarketplaceStats,
  marketplaceStats,
} from "@/lib/marketplace";
import { getMarketplaceRestaurant } from "@/lib/restaurants";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Reads use the signed-in user's own Supabase session, so row level security decides
// what they can see. Signed-out visitors can't read listings at all, so they get none.

/** Listings a buyer can still book: on sale, window not over, not their own, at a shown restaurant. */
async function queryAvailableListings(filter: { restaurantSlug?: string; id?: string } = {}) {
  const userId = await getCurrentUserId();
  if (!userId) return [];

  const supabase = await createClient();
  let query = supabase
    .from("listings")
    .select(LISTING_ROW_COLUMNS)
    .eq("status", "available")
    .gt("available_until", new Date().toISOString())
    // Row level security also shows sellers their own listings, which they can't buy.
    .neq("seller_id", userId)
    .order("total_price_in_cents");
  if (filter.restaurantSlug) query = query.eq("restaurant_slug", filter.restaurantSlug);
  if (filter.id) query = query.eq("id", filter.id);

  const { data, error } = await query;
  if (error) throw new Error(`Couldn't load listings: ${error.message}`);

  return (data as ListingRow[])
    .map(listingFromRow)
    .filter((listing) => getMarketplaceRestaurant(listing.restaurantSlug) !== undefined);
}

export async function getAvailableListings(restaurantSlug?: string): Promise<MarketplaceListing[]> {
  return queryAvailableListings({ restaurantSlug });
}

export async function getListing(id: string): Promise<MarketplaceListing | undefined> {
  // Listing ids are UUIDs; anything else can't match and would make Postgres reject the query.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return undefined;
  const [listing] = await queryAvailableListings({ id });
  return listing;
}

export async function getListingCountsByRestaurant(): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  for (const listing of await getAvailableListings()) {
    counts.set(listing.restaurantSlug, (counts.get(listing.restaurantSlug) ?? 0) + 1);
  }
  return counts;
}

export async function getMarketplaceStats(): Promise<MarketplaceStats> {
  return marketplaceStats(await getAvailableListings());
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The signed-in seller's own open listings whose window hasn't ended yet.
 * Reads use their own session and row level security.
 */
export async function getMyActiveListings(): Promise<{ listings: MarketplaceListing[]; unavailable?: boolean }> {
  const userId = await getCurrentUserId();
  if (!userId) return { listings: [] };

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("listings")
      .select(LISTING_ROW_COLUMNS)
      .eq("seller_id", userId)
      .eq("status", "available")
      .gt("available_until", new Date().toISOString())
      .order("available_from", { ascending: true });

    if (error) throw new Error(`Couldn't load your listings: ${error.message}`);
    return { listings: (data as ListingRow[]).map(listingFromRow) };
  } catch (error) {
    console.error(error);
    return { listings: [], unavailable: true };
  }
}

export type ListingMutationResult =
  | { ok: true; listing?: MarketplaceListing }
  | { ok: false; reason: "not_found" | "failed" };

/**
 * Updates one of the seller's still-available listings. Filtering by both seller_id and
 * status='available' ensures sold or cancelled listings (and other users' listings) cannot be altered.
 */
export async function updateSellerListing(
  sellerId: string,
  listingId: string,
  listing: NewListing,
): Promise<ListingMutationResult> {
  if (!UUID_PATTERN.test(listingId)) return { ok: false, reason: "not_found" };

  const { data, error } = await createAdminClient()
    .from("listings")
    .update({
      restaurant_slug: listing.restaurantSlug,
      swipe_count: listing.swipeCount,
      total_price_in_cents: listing.totalPriceInCents,
      available_from: listing.availableFrom,
      available_until: listing.availableUntil,
    })
    .eq("id", listingId)
    .eq("seller_id", sellerId)
    .eq("status", "available")
    .select(LISTING_ROW_COLUMNS)
    .maybeSingle();

  if (error) {
    console.error(`Couldn't update the listing: ${error.message}`);
    return { ok: false, reason: "failed" };
  }
  if (!data) return { ok: false, reason: "not_found" };
  return { ok: true, listing: listingFromRow(data as ListingRow) };
}

/**
 * Removes an unsold listing from the marketplace by marking it cancelled (rows are kept
 * rather than hard-deleted so any historical declined/cancelled order references stay intact).
 */
export async function cancelSellerListing(sellerId: string, listingId: string): Promise<ListingMutationResult> {
  if (!UUID_PATTERN.test(listingId)) return { ok: false, reason: "not_found" };

  const { data, error } = await createAdminClient()
    .from("listings")
    .update({ status: "cancelled" })
    .eq("id", listingId)
    .eq("seller_id", sellerId)
    .eq("status", "available")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error(`Couldn't cancel the listing: ${error.message}`);
    return { ok: false, reason: "failed" };
  }
  if (!data) return { ok: false, reason: "not_found" };
  return { ok: true };
}

/**
 * Saves a listing that has already passed validateListingDraft. Signed-in users can't write
 * listings directly under row level security, so this uses the admin client. Callers must
 * pass the id of the signed-in user, never one taken from the form.
 */
export async function insertListing(sellerId: string, listing: NewListing): Promise<MarketplaceListing> {
  const { data, error } = await createAdminClient()
    .from("listings")
    .insert({
      seller_id: sellerId,
      restaurant_slug: listing.restaurantSlug,
      swipe_count: listing.swipeCount,
      total_price_in_cents: listing.totalPriceInCents,
      available_from: listing.availableFrom,
      available_until: listing.availableUntil,
    })
    .select(LISTING_ROW_COLUMNS)
    .single();

  if (error) throw new Error(`Couldn't save the listing: ${error.message}`);
  return listingFromRow(data as ListingRow);
}
