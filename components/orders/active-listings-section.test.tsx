import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ActiveListingsSection } from "@/components/orders/active-listings-section";
import { deleteListing, updateListing } from "@/app/(dashboard)/listings/actions";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/(dashboard)/listings/actions", () => ({
  updateListing: vi.fn(),
  deleteListing: vi.fn(),
}));

// Friday, November 27 2026, 12:10 PM campus time.
const now = "2026-11-27T17:10:00Z";
const entry = {
  listing: {
    id: "00000000-0000-4000-8000-000000000099",
    restaurantSlug: "chick-fil-a",
    swipeCount: 1,
    totalPriceInCents: 800,
    availableFrom: "2026-11-27T18:00:00Z", // 1:00 PM campus time
    availableUntil: "2026-11-27T20:00:00Z", // 3:00 PM campus time
  },
  restaurantName: "Chick-fil-A",
  windowLabel: "Today, 1:00 – 3:00 PM",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(updateListing).mockResolvedValue({ ok: true });
  vi.mocked(deleteListing).mockResolvedValue({ ok: true });
});

describe("ActiveListingsSection", () => {
  it("shows an empty state when the seller has no open listings", () => {
    render(<ActiveListingsSection entries={[]} now={now} />);
    expect(screen.getByText(/don't have any active listings/i)).toBeInTheDocument();
  });

  it("lets a seller edit an active listing's price and saves it", async () => {
    render(<ActiveListingsSection entries={[entry]} now={now} />);

    expect(screen.getByText(/Chick-fil-A · \$8\.00/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    const priceInput = screen.getByLabelText(/Total price/i);
    expect(priceInput).toHaveValue("8.00");

    fireEvent.change(priceInput, { target: { value: "7.50" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(updateListing).toHaveBeenCalledWith(
        expect.objectContaining({
          listingId: entry.listing.id,
          restaurant: "chick-fil-a",
          swipes: "1",
          price: "7.50",
        }),
      );
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("blocks saving an invalid price above the swipe register cap", () => {
    render(<ActiveListingsSection entries={[entry]} now={now} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    fireEvent.change(screen.getByLabelText(/Total price/i), { target: { value: "20.00" } });
    expect(screen.getByText(/highest price/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("requires confirmation before deleting a listing", async () => {
    render(<ActiveListingsSection entries={[entry]} now={now} />);

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleteListing).not.toHaveBeenCalled();
    expect(screen.getByText(/Remove this listing from the marketplace/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(deleteListing).toHaveBeenCalledWith(entry.listing.id));
    expect(refresh).toHaveBeenCalled();
  });
});
