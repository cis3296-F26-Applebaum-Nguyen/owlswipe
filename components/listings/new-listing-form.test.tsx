import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NewListingForm } from "@/components/listings/new-listing-form";

// The real action talks to Supabase on the server; these tests only cover the form.
vi.mock("@/app/(dashboard)/listings/new/actions", () => ({ createListing: vi.fn() }));
import type { Restaurant } from "@/lib/restaurants";

const restaurant: Restaurant = { slug: "zen", name: "Zen", brandColor: "#334155" };
// Friday, November 27 2026, 12:10 PM campus time.
const now = "2026-11-27T17:10:00Z";

describe("NewListingForm", () => {
  it("defaults to today's next half hour and a two-hour window", () => {
    render(<NewListingForm now={now} restaurant={restaurant} />);

    expect(screen.getByRole("radio", { name: "Today" })).toBeChecked();
    expect(screen.getByLabelText("From")).toHaveDisplayValue("12:30 PM");
    expect(screen.getByLabelText("Until")).toHaveDisplayValue("2:30 PM");
    expect(screen.getByRole("button", { name: "Post listing" })).toBeDisabled();
  });

  it("previews the listing once the price is valid", () => {
    render(<NewListingForm now={now} restaurant={restaurant} />);

    fireEvent.change(screen.getByLabelText("Total price for the bundle"), { target: { value: "8" } });

    expect(screen.getByText("$8.00")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post listing" })).toBeEnabled();
  });

  it("raises the price limit for a double", () => {
    render(<NewListingForm now={now} restaurant={restaurant} />);

    fireEvent.change(screen.getByLabelText("Total price for the bundle"), { target: { value: "15" } });
    expect(screen.getByText(/that's the highest price/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /2 swipes/ }));
    expect(screen.queryByText(/that's the highest price/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post listing" })).toBeEnabled();
  });
});
