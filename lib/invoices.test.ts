import { describe, expect, it } from "vitest";

import {
    formatInvoiceNumber,
    formatOrderTimestamp,
    formatPerSwipeFromCents,
    formatPickupWindow,
    formatRequestInvoiceNumber,
    getOrderStatusLabel,
    isPastOrderStatus,
} from "@/lib/invoices";
import type { OrderRequest } from "@/lib/orders";

describe("lib/invoices", () => {
    it("formats a consistent invoice number from an order summary", () => {
        expect(
        formatInvoiceNumber({
            id: "ord_98f7a6b5c4d3",
            createdAt: "2026-12-02T17:47:34.000Z",
        }),
        ).toBe("INV-20261202-ORD98F");
    });

    it("formats an invoice number from an order request id", () => {
        const request: Pick<OrderRequest, "id"> = { id: "req-abc123" };
        expect(formatRequestInvoiceNumber(request)).toBe("INV-REQABC12");
    });

    it("maps order statuses to readable labels and identifies past statuses", () => {
        expect(getOrderStatusLabel("awaiting_seller")).toBe("Waiting for seller");
        expect(getOrderStatusLabel("completed")).toBe("Completed");
        expect(getOrderStatusLabel("declined")).toBe("Declined");

        expect(isPastOrderStatus("completed")).toBe(true);
        expect(isPastOrderStatus("declined")).toBe(true);
        expect(isPastOrderStatus("cancelled")).toBe(true);
        expect(isPastOrderStatus("awaiting_seller")).toBe(false);
    });

    it("formats per-swipe price safely", () => {
        expect(formatPerSwipeFromCents(1500, 2)).toBe("$7.50");
        expect(formatPerSwipeFromCents(1000, 0)).toBe("$0.00");
    });

    it("formats valid pickup windows and timestamps without throwing", () => {
        const windowLabel = formatPickupWindow("2026-12-02T12:15:00.000Z");
        expect(windowLabel).toContain("Dec 2, 2026");

        const timestampLabel = formatOrderTimestamp("2026-12-02T12:15:00.000Z");
        expect(timestampLabel).toContain("Dec 2, 2026");
    });
});