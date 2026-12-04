import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
vi.mock("@/app/(dashboard)/payments/actions", () => ({ startPayment: vi.fn() }));

import { CheckoutForm } from "@/components/checkout/checkout-form";

it("prevents wallet payment when the balance couldn't be loaded", () => {
  render(<CheckoutForm listingId="listing" pickupAt="2026-12-03T18:00:00Z" orderDetails="Meal" totalInCents={500} balanceInCents={null} />);
  fireEvent.click(screen.getByRole("radio", { name: "OwlSwipe balance" }));
  expect(screen.getByText(/Your balance couldn't be loaded/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Pay $5.00" })).toBeDisabled();
  expect(screen.queryByText("$0.00")).not.toBeInTheDocument();
});
