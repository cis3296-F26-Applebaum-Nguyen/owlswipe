import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { DepositForm } from "@/components/payments/deposit-form";
import { startPayment } from "@/app/(dashboard)/payments/actions";

vi.mock("@/app/(dashboard)/payments/actions", () => ({ startPayment: vi.fn() }));
beforeEach(() => { vi.mocked(startPayment).mockReset().mockResolvedValue({ error: "Retry this payment" }); });

it("validates the deposit amount without submitting a payment", () => {
  render(<DepositForm />);
  fireEvent.change(screen.getByLabelText("Amount (USD)"), { target: { value: "1" } });
  fireEvent.click(screen.getByRole("button", { name: "Add funds" }));
  expect(screen.getByRole("alert")).toHaveTextContent("between $5 and $100");
  expect(startPayment).not.toHaveBeenCalled();
});

it("reuses the request ID when retrying an interrupted deposit", async () => {
  render(<DepositForm />);
  fireEvent.click(screen.getByRole("button", { name: "Add funds" }));
  await screen.findByText("Retry this payment");
  await waitFor(() => expect(screen.getByRole("button", { name: "Add funds" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Add funds" }));
  await waitFor(() => expect(startPayment).toHaveBeenCalledTimes(2));
  expect(vi.mocked(startPayment).mock.calls[1][0]).toEqual(vi.mocked(startPayment).mock.calls[0][0]);
});
