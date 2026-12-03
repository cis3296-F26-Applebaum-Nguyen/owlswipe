import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { CheckoutForm } from "@/components/checkout/checkout-form";

const order = { listingId: "listing-1", pickup: "12:30", details: "8 ct Nuggets Meal" };
const action = async () => ({});

it("prevents wallet payment when the balance couldn't be loaded", () => {
  render(<CheckoutForm action={action} balanceInCents={null} order={order} totalInCents={500} />);
  fireEvent.click(screen.getByRole("radio", { name: "OwlSwipe balance" }));
  expect(screen.getByText(/Your balance couldn't be loaded/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Pay $5.00" })).toBeDisabled();
  expect(screen.queryByText("$0.00")).not.toBeInTheDocument();
});
