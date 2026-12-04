import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@/app/(dashboard)/payments/actions", () => ({ startPayment: vi.fn() }));

import { CheckoutForm } from "@/components/checkout/checkout-form";

it("prevents wallet payment when the balance couldn't be loaded", () => {
  render(
    <CheckoutForm
      balanceInCents={null}
      listingId="listing"
      orderDetails="Meal"
      pickupAt="2026-12-03T18:00:00Z"
      totalInCents={500}
    />,
  );
  fireEvent.click(screen.getByRole("radio", { name: "OwlSwipe balance" }));
  expect(screen.getByText(/Your balance couldn't be loaded/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Pay $5.00" })).toBeDisabled();
  expect(screen.queryByText("$0.00")).not.toBeInTheDocument();
});

it("disables card checkout when pickup is more than four days away", () => {
  render(
    <CheckoutForm
      balanceInCents={1000}
      cardCheckoutAllowed={false}
      listingId="listing"
      orderDetails="Meal"
      pickupAt="2026-12-10T18:00:00Z"
      totalInCents={500}
    />,
  );
  expect(screen.getByRole("radio", { name: "OwlSwipe balance" })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: "Card" }));
  expect(screen.getByText(/within four days of pickup/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Pay $5.00" })).toBeDisabled();
});
