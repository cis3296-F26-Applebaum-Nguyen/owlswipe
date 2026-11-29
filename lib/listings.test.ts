import { describe, expect, it } from "vitest";

import {
  campusDateTime,
  endTimeOptions,
  listingDays,
  parsePriceToCents,
  priceProblem,
  startTimeOptions,
  validateListingDraft,
} from "@/lib/listings";

// Friday, November 27 2026, 12:10 PM campus time (UTC-5).
const now = new Date("2026-11-27T17:10:00Z");

const valid = {
  restaurant: "wingstop",
  swipes: "2",
  day: "2026-11-28",
  from: "11:00",
  until: "13:00",
  price: "15",
};

describe("parsePriceToCents", () => {
  it("reads dollars with optional cents and dollar sign", () => {
    expect(parsePriceToCents("8")).toBe(800);
    expect(parsePriceToCents("8.5")).toBe(850);
    expect(parsePriceToCents("$8.50")).toBe(850);
    expect(parsePriceToCents(" 12.05 ")).toBe(1205);
  });

  it("rejects anything that isn't a plain price", () => {
    for (const value of ["", "abc", "-1", "8.", "8.555", "1e3"]) {
      expect(parsePriceToCents(value)).toBeUndefined();
    }
  });
});

describe("priceProblem", () => {
  it("allows up to what the swipes are worth", () => {
    expect(priceProblem("10.70", 1)).toBeUndefined();
    expect(priceProblem("21.40", 2)).toBeUndefined();
  });

  it("explains prices that are too high, too low or unreadable", () => {
    expect(priceProblem("10.71", 1)).toContain("$10.70");
    expect(priceProblem("0.99", 1)).toContain("$1.00");
    expect(priceProblem("ten", 1)).toContain("Enter a price");
  });
});

describe("campusDateTime", () => {
  it("uses the campus offset for the given day", () => {
    expect(campusDateTime("2026-11-27", 13 * 60).toISOString()).toBe("2026-11-27T18:00:00.000Z");
    expect(campusDateTime("2026-07-01", 13 * 60).toISOString()).toBe("2026-07-01T17:00:00.000Z");
  });
});

describe("listingDays", () => {
  it("lists a week of campus days starting today", () => {
    const days = listingDays(now);
    expect(days).toHaveLength(7);
    expect(days.slice(0, 3)).toEqual([
      { value: "2026-11-27", label: "Today" },
      { value: "2026-11-28", label: "Tomorrow" },
      { value: "2026-11-29", label: "Sun, Nov 29" },
    ]);
  });

  it("uses the campus date late at night", () => {
    expect(listingDays(new Date("2026-11-28T04:30:00Z"))[0]?.value).toBe("2026-11-27");
  });
});

describe("start and end times", () => {
  it("starts today's options at the next half hour", () => {
    const options = startTimeOptions("2026-11-27", now);
    expect(options[0]).toBe(12 * 60 + 30);
    expect(options.at(-1)).toBe(18 * 60 + 30);
  });

  it("offers the whole pickup day on later days", () => {
    expect(startTimeOptions("2026-11-28", now)[0]).toBe(7 * 60);
  });

  it("has nothing left late at night", () => {
    expect(startTimeOptions("2026-11-27", new Date("2026-11-28T04:30:00Z"))).toEqual([]);
  });

  it("only offers end times that leave buyers a pickup slot", () => {
    // At 12:40 the first slot a buyer can book is 1:15–1:30 PM.
    const later = new Date("2026-11-27T17:40:00Z");
    expect(startTimeOptions("2026-11-27", later)[0]).toBe(13 * 60);
    expect(endTimeOptions("2026-11-27", 13 * 60, later)[0]).toBe(13 * 60 + 30);
  });
});

describe("validateListingDraft", () => {
  it("turns a valid submission into a listing", () => {
    expect(validateListingDraft(valid, now)).toEqual({
      success: true,
      listing: {
        restaurantSlug: "wingstop",
        swipeCount: 2,
        totalPriceInCents: 1500,
        availableFrom: "2026-11-28T16:00:00.000Z",
        availableUntil: "2026-11-28T18:00:00.000Z",
      },
    });
  });

  it("reports missing and malformed fields", () => {
    const result = validateListingDraft({ ...valid, restaurant: "starbucks", swipes: "3", from: null }, now);
    expect(result).toEqual({
      success: false,
      errors: {
        restaurant: "Choose a restaurant.",
        swipes: "Choose 1 or 2 swipes.",
        from: "Choose when your window starts.",
      },
    });
  });

  it("only accepts restaurants shown on the marketplace", () => {
    expect(validateListingDraft({ ...valid, restaurant: "halal-shack" }, now).success).toBe(true);
    const hidden = validateListingDraft({ ...valid, restaurant: "honeygrow" }, now);
    expect(!hidden.success && hidden.errors.restaurant).toBe("Choose a restaurant.");
  });

  it("rejects days outside the next week", () => {
    const result = validateListingDraft({ ...valid, day: "2026-12-10" }, now);
    expect(result.success).toBe(false);
    expect(!result.success && result.errors.day).toBeTruthy();
  });

  it("rejects windows that are too short or already over", () => {
    const tooShort = validateListingDraft({ ...valid, from: "13:00", until: "13:00" }, now);
    expect(!tooShort.success && tooShort.errors.until).toContain("at least 30 minutes");

    const over = validateListingDraft({ ...valid, day: "2026-11-27", from: "07:00", until: "12:30" }, now);
    expect(!over.success && over.errors.until).toContain("ends too soon");
  });

  it("rejects a price above what the swipes are worth", () => {
    const result = validateListingDraft({ ...valid, swipes: "1", price: "11" }, now);
    expect(!result.success && result.errors.price).toContain("$10.70");
  });
});
