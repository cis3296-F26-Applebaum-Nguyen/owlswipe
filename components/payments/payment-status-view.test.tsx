import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PaymentStatusView } from "@/components/payments/payment-status-view";
import { refreshPayment } from "@/app/(dashboard)/payments/actions";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/(dashboard)/payments/actions", () => ({
  refreshPayment: vi.fn(),
  resumePayment: vi.fn(),
  cancelPayment: vi.fn(),
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.mocked(refreshPayment).mockResolvedValue({ success: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PaymentStatusView", () => {
  it("polls automatically while waiting for the seller and shows no manual refresh button", async () => {
    render(
      <PaymentStatusView
        amountInCents={650}
        id="00000000-0000-4000-8000-000000000001"
        order={{ status: "awaiting_seller" }}
        purpose="purchase"
        status="authorized"
      />,
    );

    expect(screen.getByText("Payment reserved")).toBeInTheDocument();
    expect(screen.getByText(/Listening for seller response/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /refresh/i })).not.toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(3100);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refreshPayment).not.toHaveBeenCalled();
  });

  it("transitions to accepted state and stops polling once the seller accepts", async () => {
    const { rerender } = render(
      <PaymentStatusView
        amountInCents={650}
        id="00000000-0000-4000-8000-000000000001"
        order={{ status: "awaiting_seller" }}
        purpose="purchase"
        status="authorized"
      />,
    );

    rerender(
      <PaymentStatusView
        amountInCents={650}
        id="00000000-0000-4000-8000-000000000001"
        order={{ status: "confirmed", pickupDetails: { orderNumber: "4821", name: "Alex" } }}
        purpose="purchase"
        status="authorized"
      />,
    );

    expect(screen.getByText("Seller accepted your order")).toBeInTheDocument();
    expect(screen.getByText("#4821")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your order" })).toHaveAttribute("href", "/orders#bought");

    await vi.advanceTimersByTimeAsync(6500);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows pending pickup details and keeps polling after seller accepts until details arrive", async () => {
    render(
      <PaymentStatusView
        amountInCents={650}
        id="00000000-0000-4000-8000-000000000001"
        order={{ status: "confirmed" }}
        purpose="purchase"
        status="authorized"
      />,
    );

    expect(screen.getByText("Seller accepted your order")).toBeInTheDocument();
    expect(screen.getByText("Pickup details pending")).toBeInTheDocument();
    expect(screen.getAllByText("Pending…")).toHaveLength(2);

    await vi.advanceTimersByTimeAsync(3100);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("checks Stripe automatically when pending without showing a refresh button", async () => {
    render(
      <PaymentStatusView
        amountInCents={650}
        id="00000000-0000-4000-8000-000000000001"
        purpose="purchase"
        status="pending"
      />,
    );

    expect(screen.queryByRole("button", { name: /refresh/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue payment" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel payment" })).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(3100);
    expect(refreshPayment).toHaveBeenCalledWith("00000000-0000-4000-8000-000000000001");
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
