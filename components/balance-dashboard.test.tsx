import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BalanceDashboard } from "@/components/balance-dashboard";
import type { WalletTransaction } from "@/src/server/modules/wallet";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/(dashboard)/payments/actions", () => ({ startPayment: vi.fn() }));

const wallet = { availableInCents: 2450, pendingInCents: 800 };
const transaction = (id: string, status: WalletTransaction["status"] = "succeeded"): WalletTransaction => ({
  id, status, type: "sale", amountInCents: 800, orderId: "order-12345678", createdAt: "2026-12-03T15:00:00Z",
});

describe("BalanceDashboard", () => {
  it("shows zero balances, offers test deposits, and keeps cash-outs disabled", () => {
    render(<BalanceDashboard wallet={{ availableInCents: 0, pendingInCents: 0 }} transactions={[]} />);
    expect(screen.getAllByText("$0.00")).toHaveLength(2);
    expect(screen.getByText("No transactions yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add funds" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Cash out" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Sell a swipe" })).toHaveAttribute("href", "/listings/new");
  });

  it("filters history by status and formats credits and debits distinctly", () => {
    render(<BalanceDashboard wallet={wallet} transactions={[
      transaction("completed"), transaction("pending", "pending"),
      { ...transaction("failed", "failed"), type: "purchase", amountInCents: 500 },
    ]} />);
    const list = screen.getByRole("list", { name: "Wallet transactions" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(within(list).getByText("−$5.00")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Filter activity"), { target: { value: "pending" } });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(within(list).getByText("Pending")).toBeInTheDocument();
    expect(within(list).getByText("+$8.00")).toBeInTheDocument();
    expect(within(list).getByText(/10:00 AM/)).toBeInTheDocument();
  });

  it("shows more history and resets the limit when filtering", () => {
    render(<BalanceDashboard wallet={wallet} transactions={Array.from({ length: 12 }, (_, index) => transaction(String(index)))} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
    fireEvent.change(screen.getByLabelText("Filter activity"), { target: { value: "pending" } });
    expect(screen.getByText("No matching transactions")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Filter activity"), { target: { value: "all" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(10);
  });

  it("doesn't represent a load failure as an empty wallet and offers refresh", () => {
    render(<BalanceDashboard wallet={null} transactions={[]} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Your balance couldn't be loaded.");
    expect(screen.queryByText("$0.00")).not.toBeInTheDocument();
    expect(screen.queryByText("No transactions yet")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Refresh balance" }));
    expect(refresh).toHaveBeenCalled();
  });
});
