import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUserId: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { getCurrentUserId } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { getWalletOverview } from "@/lib/data/wallet";

const query = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  range: vi.fn(),
};
const from = vi.fn(() => query);

beforeEach(() => {
  vi.clearAllMocks();
  query.range.mockReset();
  vi.mocked(getCurrentUserId).mockResolvedValue("current-user");
  vi.mocked(createClient).mockResolvedValue({ from } as unknown as Awaited<ReturnType<typeof createClient>>);
});

describe("wallet data access", () => {
  it("shows a zero wallet for a signed-in user with no payments", async () => {
    query.range.mockResolvedValueOnce({ data: [], error: null });
    expect(await getWalletOverview()).toEqual({ wallet: { availableInCents: 0, pendingInCents: 0 }, transactions: [] });
    expect(query.eq).toHaveBeenCalledWith("user_id", "current-user");
  });

  it("doesn't query private payments when signed out", async () => {
    vi.mocked(getCurrentUserId).mockResolvedValue(null);
    expect(await getWalletOverview()).toEqual({ wallet: { availableInCents: 0, pendingInCents: 0 }, transactions: [] });
    expect(createClient).not.toHaveBeenCalled();
  });

  it("scopes reads to the current user and includes older pages in the balance", async () => {
    const row = { id: "payment", amount_in_cents: 100, type: "deposit", status: "succeeded", order_id: null, created_at: "2026-12-03T15:00:00Z" };
    query.range.mockResolvedValueOnce({ data: Array.from({ length: 100 }, (_, index) => ({ ...row, id: `payment-${index}` })), error: null });
    query.range.mockResolvedValueOnce({ data: [{ ...row, id: "older-payment", amount_in_cents: 700 }], error: null });
    const result = await getWalletOverview();
    expect(from).toHaveBeenCalledWith("payments");
    expect(query.eq).toHaveBeenCalledWith("user_id", "current-user");
    expect(query.order).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(query.order).toHaveBeenCalledWith("id", { ascending: false });
    expect(query.range).toHaveBeenNthCalledWith(1, 0, 99);
    expect(query.range).toHaveBeenNthCalledWith(2, 100, 199);
    expect(result.wallet).toEqual({ availableInCents: 10700, pendingInCents: 0 });
    expect(result.transactions).toHaveLength(101);
    expect(result.transactions[100]).toMatchObject({ id: "older-payment", amountInCents: 700, status: "succeeded", orderId: null });
  });

  it("returns unavailable rather than zero or a partial balance when a later page fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const row = { id: "payment", amount_in_cents: 100, type: "deposit", status: "succeeded", order_id: null, created_at: "2026-12-03T15:00:00Z" };
    query.range.mockResolvedValueOnce({ data: Array.from({ length: 100 }, () => row), error: null });
    query.range.mockResolvedValueOnce({ data: null, error: { message: "Database unavailable" } });
    expect(await getWalletOverview()).toEqual({ wallet: null, transactions: [] });
    log.mockRestore();
  });
});
