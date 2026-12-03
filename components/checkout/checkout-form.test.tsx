import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { CheckoutForm } from "@/components/checkout/checkout-form";

it("prevents wallet payment when the balance couldn't be loaded", () => {
  render(<CheckoutForm totalInCents={500} balanceInCents={null} />);
  fireEvent.click(screen.getByRole("radio", { name: "OwlSwipe balance" }));
  expect(screen.getByText(/Your balance couldn't be loaded/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Pay $5.00" })).toBeDisabled();
  expect(screen.queryByText("$0.00")).not.toBeInTheDocument();
});
