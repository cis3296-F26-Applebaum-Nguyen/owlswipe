import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { HomeDashboard } from "@/components/home-dashboard";
import type { MarketplaceListing } from "@/lib/marketplace";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const now = new Date("2026-12-01T15:00:00Z");
const listing = (id: string, swipeCount: number, totalPriceInCents: number): MarketplaceListing => ({
  id,
  restaurantSlug: "chick-fil-a",
  swipeCount,
  totalPriceInCents,
  availableFrom: "2026-12-01T16:00:00Z",
  availableUntil: "2026-12-01T20:00:00Z",
});
const wallet = { availableInCents: 2450, pendingInCents: 800 };

describe("HomeDashboard", () => {
  it("keeps the page usable when the wallet is unavailable", () => {
    render(<HomeDashboard listings={[]} now={now} signedIn wallet={null} />);
    expect(screen.getAllByText("Unavailable")).toHaveLength(2);
    expect(screen.queryByText("$0.00")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Wallet details" })).toHaveAttribute("href", "/balance");
  });

  it("shows listings as tickets with a summary, and the wallet", () => {
    render(
      <HomeDashboard
        listings={[listing("a", 1, 500), listing("b", 2, 1400)]}
        now={now}
        signedIn
        wallet={wallet}
      />,
    );

    expect(screen.getByText("3 swipes for sale right now, from $5.00 a swipe.")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("$24.50")).toBeInTheDocument();
    expect(screen.getByText("$8.00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /sell a swipe/i })).toHaveAttribute("href", "/listings/new");
    expect(screen.getByRole("link", { name: /add funds/i })).toHaveAttribute("href", "/balance#add-funds");
  });

  it("invites the first listing when nothing is for sale", () => {
    render(<HomeDashboard listings={[]} now={now} signedIn wallet={wallet} />);

    expect(screen.getByText("No swipes listed yet")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /sell a swipe/i })).toHaveLength(1);
  });

  it("asks signed-out visitors to sign in and hides the wallet", () => {
    render(<HomeDashboard listings={[]} now={now} signedIn={false} wallet={wallet} />);

    expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login");
    expect(screen.queryByText("$24.50")).not.toBeInTheDocument();
  });
});
