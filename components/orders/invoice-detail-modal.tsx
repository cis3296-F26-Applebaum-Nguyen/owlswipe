"use client";

import { FileText, Printer, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
    formatOrderTimestamp,
    formatPerSwipeFromCents,
    type OrderInvoiceItem,
} from "@/lib/invoices";
import { declineReasonLabel } from "@/lib/orders";
import { cn, formatCents } from "@/lib/utils";

type Props = {
    item: OrderInvoiceItem | null;
    onClose: () => void;
};

const modalStatusStyles: Record<
    OrderInvoiceItem["request"]["status"],
    { label: string; className: string }
    > = {
    awaiting_seller: {
        label: "Waiting for seller",
        className: "bg-amber-400/15 text-amber-200 ring-amber-400/30",
    },
    accepted: {
        label: "Accepted",
        className: "bg-emerald-400/15 text-emerald-200 ring-emerald-400/30",
    },
    declined: {
        label: "Declined",
        className: "bg-rose-400/15 text-rose-200 ring-rose-400/30",
    },
};

export function InvoiceDetailModal({ item, onClose }: Props) {
    if (!item) return null;

    const { invoiceNumber, pickupLabel, restaurantName, request } = item;
    const status = modalStatusStyles[request.status];
    const swipes = `${request.swipeCount} ${request.swipeCount === 1 ? "swipe" : "swipes"}`;

    return (
        <div
        aria-labelledby="invoice-modal-title"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        role="dialog"
        >
        <div className="w-full max-w-lg space-y-5 rounded-xl bg-slate-900 p-6 text-slate-100 shadow-2xl ring-1 ring-white/15">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex items-start gap-3">
                <div className="rounded-lg bg-white/10 p-2 text-slate-200">
                <FileText aria-hidden="true" className="size-5" />
                </div>
                <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Detailed Invoice
                </p>
                <h2 className="mt-0.5 font-mono text-lg font-semibold" id="invoice-modal-title">
                    {invoiceNumber}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">Order ID: {request.id}</p>
                </div>
            </div>
            <span
                className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold ring-1",
                status.className,
                )}
            >
                {status.label}
            </span>
            </div>

            <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Restaurant</dt>
                <dd className="text-right font-medium">{restaurantName}</dd>
            </div>
            <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Pickup slot</dt>
                <dd className="text-right font-medium">{pickupLabel}</dd>
            </div>
            <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Scheduled start</dt>
                <dd className="text-right font-medium">{formatOrderTimestamp(request.pickupAt)}</dd>
            </div>
            <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Meal swipes</dt>
                <dd className="text-right font-medium">
                {swipes} · {formatPerSwipeFromCents(request.totalPriceInCents, request.swipeCount)} each
                </dd>
            </div>
            <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Swipe budget</dt>
                <dd className="text-right font-medium">{formatCents(request.budgetInCents)}</dd>
            </div>
            </dl>

            <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Order</p>
            <p className="mt-1 whitespace-pre-wrap break-words rounded-md bg-black/25 p-3 text-sm">
                {request.orderDetails}
            </p>
            </div>

            {request.status === "declined" ? (
            <div className="rounded-md bg-rose-500/10 p-3 text-sm text-rose-100 ring-1 ring-rose-400/20">
                <p className="font-medium">
                {request.declineReason
                    ? declineReasonLabel(request.declineReason)
                    : "Declined by the seller"}
                </p>
                {request.declineNote ? (
                <p className="mt-1 text-rose-200/80">&ldquo;{request.declineNote}&rdquo;</p>
                ) : null}
                <p className="mt-1 text-xs text-rose-200/70">Payment hold status: released.</p>
            </div>
            ) : null}

            <div className="flex items-center justify-between border-t border-white/10 pt-4">
            <span className="text-sm font-medium text-slate-300">Total paid</span>
            <span className="text-lg font-bold text-white">
                {formatCents(request.totalPriceInCents)}
            </span>
            </div>

            <div className="flex justify-end gap-2">
            <Button
                className="bg-white/10 text-slate-100 hover:bg-white/15"
                onClick={() => window.print()}
                type="button"
            >
                <Printer aria-hidden="true" />
                Print
            </Button>
            <Button
                className="bg-white/10 text-slate-100 hover:bg-white/15"
                onClick={onClose}
                type="button"
            >
                <X aria-hidden="true" />
                Close
            </Button>
            </div>
        </div>
        </div>
    );
}