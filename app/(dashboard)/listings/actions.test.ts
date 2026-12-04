import { beforeEach, describe, expect, it, vi } from "vitest";

import { deleteListing, updateListing } from "@/app/(dashboard)/listings/actions";

const mocks = vi.hoisted(() => ({
  userId: vi.fn(),
  update: vi.fn(),
  cancel: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUserId: mocks.userId }));
vi.mock("@/lib/data/listings", () => ({
  updateSellerListing: mocks.update,
  cancelSellerListing: mocks.cancel,
}));

const listingId = "00000000-0000-4000-8000-000000000099";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.userId.mockResolvedValue("verified-seller");
  mocks.update.mockResolvedValue({ ok: true });
  mocks.cancel.mockResolvedValue({ ok: true });
});

describe("seller listing actions", () => {
  it("requires authentication before editing or deleting", async () => {
    mocks.userId.mockResolvedValue(null);
    expect(await deleteListing(listingId)).toEqual({
      ok: false,
      message: expect.stringMatching(/Sign in/),
    });
    expect(mocks.cancel).not.toHaveBeenCalled();
  });

  it("rejects invalid price edits without touching the database", async () => {
    const result = await updateListing({
      listingId,
      restaurant: "chick-fil-a",
      swipes: "1",
      day: "2026-12-05",
      from: "12:00",
      until: "14:00",
      price: "0.25",
    });
    expect(result.ok).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("passes the signed-in seller ID to cancelSellerListing and reports already-sold listings", async () => {
    mocks.cancel.mockResolvedValue({ ok: false, reason: "not_found" });
    const result = await deleteListing(listingId);
    expect(mocks.cancel).toHaveBeenCalledWith("verified-seller", listingId);
    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(/already sold or removed/),
    });
  });
});
