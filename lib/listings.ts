import { z } from "zod";

import {
  CAMPUS_TIME_ZONE,
  campusMinuteOfDay,
  type MarketplaceListing,
  PICKUP_DAY_END,
  PICKUP_DAY_START,
  PICKUP_LEAD_MINUTES,
  PICKUP_RANGE_STEP_MINUTES,
  parseTimeParam,
  pickupSlots,
  SWIPE_VALUE_IN_CENTS,
  toTimeParam,
} from "@/lib/marketplace";
import { getMarketplaceRestaurant } from "@/lib/restaurants";
import { formatCents } from "@/lib/utils";

// Rules for the sell page. The marketplace (lib/marketplace.ts) decides how buyers see
// and book a listing; this file decides what a seller is allowed to post.

/** Sellers can list up to a week ahead: today plus the next six days. */
export const LISTING_DAYS_AHEAD = 7;

/** Shortest availability window a seller can offer. */
export const MIN_WINDOW_MINUTES = 30;

/** Window length the form suggests once a start time is picked. */
export const DEFAULT_WINDOW_MINUTES = 120;

/** Keeps out typos like $0.08. (Stripe can't charge less than $0.50 anyway.) */
export const MIN_PRICE_IN_CENTS = 100;

/** A bundle can't cost more than its swipes are worth at the register at lunch or dinner. */
export function maxPriceInCents(swipeCount: number) {
  return swipeCount * SWIPE_VALUE_IN_CENTS;
}

/** "8", "8.5", "$8.50" → cents. Undefined for anything else. */
export function parsePriceToCents(value: string) {
  const match = value
    .trim()
    .replace(/^\$\s*/, "")
    .match(/^(\d{1,4})(?:\.(\d{1,2}))?$/);
  if (!match) return undefined;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Why this price can't be used for a bundle of `swipeCount` swipes, or undefined if it's fine. */
export function priceProblem(value: string, swipeCount: number) {
  const cents = parsePriceToCents(value);
  if (cents === undefined) return "Enter a price like 8 or 8.50.";
  if (cents < MIN_PRICE_IN_CENTS) return `The lowest price is ${formatCents(MIN_PRICE_IN_CENTS)}.`;
  const max = maxPriceInCents(swipeCount);
  if (cents > max) {
    return `${swipeCount === 1 ? "One swipe is" : `${swipeCount} swipes are`} worth ${formatCents(max)} at the register, so that's the highest price.`;
  }
  return undefined;
}

const campusDate = new Intl.DateTimeFormat("en-CA", { timeZone: CAMPUS_TIME_ZONE });
const campusOffset = new Intl.DateTimeFormat("en-US", {
  timeZone: CAMPUS_TIME_ZONE,
  timeZoneName: "longOffset",
});
// Day values are calendar dates, so they're formatted in UTC to avoid shifting a day.
const dayLabelFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
  month: "short",
  day: "numeric",
});

/** The instant that is `minutes` after midnight, campus time, on `day` ("2026-11-29"). */
export function campusDateTime(day: string, minutes: number) {
  // Noon UTC is after any 2 AM daylight-saving switch, so it has that day's pickup-hours offset.
  const offset = campusOffset
    .formatToParts(new Date(`${day}T12:00:00Z`))
    .find((part) => part.type === "timeZoneName")
    ?.value.slice(3);
  return new Date(`${day}T${toTimeParam(minutes)}:00${offset || "Z"}`);
}

/** Converts a listing's ISO window back to its campus-time day and start/end minutes. */
export function listingDayAndTimes(listing: Pick<MarketplaceListing, "availableFrom" | "availableUntil">) {
  const fromDate = new Date(listing.availableFrom);
  const untilDate = new Date(listing.availableUntil);
  return {
    day: campusDate.format(fromDate),
    from: campusMinuteOfDay(fromDate),
    until: campusMinuteOfDay(untilDate),
  };
}

export type ListingDay = { value: string; label: string };

/** Days a seller can list for, starting today in campus time. */
export function listingDays(now: Date): ListingDay[] {
  const today = new Date(`${campusDate.format(now)}T12:00:00Z`);
  return Array.from({ length: LISTING_DAYS_AHEAD }, (_, index) => {
    const date = new Date(today.getTime() + index * 86_400_000);
    const label = index === 0 ? "Today" : index === 1 ? "Tomorrow" : dayLabelFormatter.format(date);
    return { value: date.toISOString().slice(0, 10), label };
  });
}

/** True when a buyer could still book at least one pickup slot in this window. */
export function hasPickupSlot(day: string, from: number, until: number, now: Date) {
  const window = {
    availableFrom: campusDateTime(day, from).toISOString(),
    availableUntil: campusDateTime(day, until).toISOString(),
  };
  return pickupSlots(window, now).length > 0;
}

const STEP = PICKUP_RANGE_STEP_MINUTES;

function steps(start: number, end: number) {
  return Array.from({ length: Math.max(0, Math.floor((end - start) / STEP) + 1) }, (_, index) => start + index * STEP);
}

/** Start times a seller can pick on `day`. Times that have already passed today are left out. */
export function startTimeOptions(day: string, now: Date) {
  const isToday = day === campusDate.format(now);
  const earliest = isToday ? Math.ceil(campusMinuteOfDay(now) / STEP) * STEP : PICKUP_DAY_START;
  return steps(Math.max(PICKUP_DAY_START, earliest), PICKUP_DAY_END - MIN_WINDOW_MINUTES).filter((from) =>
    hasPickupSlot(day, from, PICKUP_DAY_END, now),
  );
}

/** End times for a window starting at `from`. Each one leaves buyers at least one pickup slot. */
export function endTimeOptions(day: string, from: number, now: Date) {
  return steps(from + MIN_WINDOW_MINUTES, PICKUP_DAY_END).filter((until) => hasPickupSlot(day, from, until, now));
}

export type ListingField = "restaurant" | "swipes" | "day" | "from" | "until" | "price";
export type ListingFieldErrors = Partial<Record<ListingField, string>>;
/** What a seller submits. The database assigns the id. */
export type NewListing = Omit<MarketplaceListing, "id">;
export type ListingDraftResult =
  | { success: true; listing: NewListing }
  | { success: false; errors: ListingFieldErrors };

const requiredString = (message: string, check: (value: string) => boolean) =>
  z.string(message).refine(check, message);

// Shape checks only. Rules that depend on other fields or on the time are below.
const draftSchema = z.object({
  restaurant: requiredString("Choose a restaurant.", (slug) => getMarketplaceRestaurant(slug) !== undefined),
  swipes: z.enum(["1", "2"], "Choose 1 or 2 swipes."),
  day: z.iso.date("Choose a day."),
  from: requiredString("Choose when your window starts.", (value) => parseTimeParam(value) !== undefined),
  until: requiredString("Choose when your window ends.", (value) => parseTimeParam(value) !== undefined),
  price: z.string("Enter a price."),
});

/**
 * Checks a sell-form submission. It runs on the server, so it never trusts the
 * options the form showed.
 */
export function validateListingDraft(input: Record<string, unknown>, now = new Date()): ListingDraftResult {
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) {
    const errors: ListingFieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as ListingField;
      errors[field] ??= issue.message;
    }
    return { success: false, errors };
  }

  const draft = parsed.data;
  const swipeCount = Number(draft.swipes);
  const from = parseTimeParam(draft.from)!;
  const until = parseTimeParam(draft.until)!;
  const errors: ListingFieldErrors = {};

  if (!listingDays(now).some((day) => day.value === draft.day)) {
    errors.day = `Choose a day within the next ${LISTING_DAYS_AHEAD} days.`;
  } else if (until - from < MIN_WINDOW_MINUTES) {
    errors.until = `Your window needs to be at least ${MIN_WINDOW_MINUTES} minutes long.`;
  } else if (!hasPickupSlot(draft.day, from, until, now)) {
    errors.until = `That window ends too soon. Buyers have to order at least ${PICKUP_LEAD_MINUTES} minutes ahead.`;
  }

  const price = priceProblem(draft.price, swipeCount);
  if (price) errors.price = price;

  if (Object.keys(errors).length > 0) return { success: false, errors };

  return {
    success: true,
    listing: {
      restaurantSlug: draft.restaurant,
      swipeCount,
      totalPriceInCents: parsePriceToCents(draft.price)!,
      availableFrom: campusDateTime(draft.day, from).toISOString(),
      availableUntil: campusDateTime(draft.day, until).toISOString(),
    },
  };
}

export type CreateListingState =
  | { status: "idle" }
  /** `message` is for problems that aren't about one field, like not being signed in. */
  | { status: "error"; errors: ListingFieldErrors; message?: string }
  | { status: "success"; listing: MarketplaceListing };
