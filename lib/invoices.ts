import type { OrderRequest } from "./orders";
import type { OrderStatus, OrderSummary } from "../src/server/modules/orders";

export function formatInvoiceNumber(order: Pick<OrderSummary, "id" | "createdAt">): string {
    const datePart = order.createdAt.slice(0, 10).replaceAll("-", "") || "00000000";
    const cleanId = order.id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    const idPart = cleanId.slice(0, 6).padEnd(6, "0");
    return `INV-${datePart}-${idPart}`;
}

export function formatRequestInvoiceNumber(request: Pick<OrderRequest, "id">): string {
    const cleanId = request.id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    return `INV-${cleanId.slice(0, 8).padEnd(6, "0")}`;
}

export function getOrderStatusLabel(status: OrderStatus): string {
    switch (status) {
        case "payment_pending":
        return "Payment pending";
        case "awaiting_seller":
        return "Waiting for seller";
        case "declined":
        return "Declined";
        case "confirmed":
        return "Accepted";
        case "completed":
        return "Completed";
        case "cancelled":
        return "Canceled";
        case "reported":
        return "Reported";
    }
}

export function isPastOrderStatus(status: OrderStatus): boolean {
    return status === "completed" || status === "declined" || status === "cancelled";
}

export function formatUsdFromCents(cents: number): string {
    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
    }).format(cents / 100);
}

export function formatPerSwipeFromCents(totalInCents: number, swipeCount: number): string {
    if (swipeCount <= 0) return formatUsdFromCents(0);
    return formatUsdFromCents(Math.round(totalInCents / swipeCount));
}

export function formatPickupWindow(pickupAtIso: string): string {
    const start = new Date(pickupAtIso);
    if (Number.isNaN(start.getTime())) return pickupAtIso;

    const end = new Date(start.getTime() + 15 * 60 * 1000);
    const dateLabel = start.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
    const timeOpts: Intl.DateTimeFormatOptions = {
        hour: "numeric",
        minute: "2-digit",
    };
    return `${dateLabel}, ${start.toLocaleTimeString("en-US", timeOpts)}–${end.toLocaleTimeString(
        "en-US",
        timeOpts,
    )}`;
}

export function formatOrderTimestamp(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

export type OrderInvoiceItem = {
    invoiceNumber: string;
    pickupLabel: string;
    restaurantName: string;
    request: OrderRequest;
};