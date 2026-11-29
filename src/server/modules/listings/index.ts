export type ListingStatus = "available" | "sold_out" | "cancelled" | "expired";

/** One bundle of 1–2 swipes, sold whole. Matches the listings table (see supabase/migrations). */
export type ListingSummary = {
  id: string;
  sellerId: string;
  restaurantSlug: string;
  swipeCount: number;
  totalPriceInCents: number;
  availableFrom: string;
  availableUntil: string;
  status: ListingStatus;
};

export type CreateListingInput = Pick<
  ListingSummary,
  "restaurantSlug" | "swipeCount" | "totalPriceInCents" | "availableFrom" | "availableUntil"
>;

export interface ListingsService {
  listAvailable(): Promise<ListingSummary[]>;
  create(input: CreateListingInput): Promise<ListingSummary>;
  cancel(listingId: string): Promise<void>;
}
