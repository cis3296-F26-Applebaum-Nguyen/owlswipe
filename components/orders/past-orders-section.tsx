"use client";

import { Clock, FileText } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { formatRequestInvoiceNumber, type OrderInvoiceItem } from "@/lib/invoices";
import { cn, formatCents } from "@/lib/utils";

import { InvoiceDetailModal } from "./invoice-detail-modal";

export type PastOrderEntry = {
    pickupLabel: string;
    request: OrderInvoiceItem["request"];
    restaurantName: string;
    };

    type Props = {
    orders: PastOrderEntry[];
};

const pastStatusStyles: Record<
    PastOrderEntry["request"]["status"],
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

export function PastOrdersSection({ orders }: Props) {
    const [selectedInvoice, setSelectedInvoice] = useState<OrderInvoiceItem | null>(null);

    return (
        <section aria-labelledby="past-orders-heading" className="scroll-mt-6 space-y-4">
        <div>
            <h2 className="text-xl font-semibold" id="past-orders-heading">
            Past orders
            </h2>
            <p className="text-sm text-slate-400">
            Order history, current status, invoice numbers, and detailed invoices.
            </p>
        </div>

        {orders.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-slate-400">
            No past orders yet.
            </p>
        ) : (
            <ul className="grid gap-3">
            {orders.map(({ pickupLabel, request, restaurantName }) => {
                const invoiceNumber = formatRequestInvoiceNumber(request);
                const status = pastStatusStyles[request.status];

                return (
                <li
                    className="space-y-3 rounded-xl bg-white/5 p-4 ring-1 ring-white/10"
                    key={request.id}
                >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">
                            {restaurantName} · {formatCents(request.totalPriceInCents)}
                        </p>
                        <span className="font-mono text-xs text-slate-400">{invoiceNumber}</span>
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-400">
                        <Clock aria-hidden="true" className="size-3.5" />
                        {pickupLabel}
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <span
                        className={cn(
                            "rounded-full px-2.5 py-1 text-xs font-semibold ring-1",
                            status.className,
                        )}
                        >
                        {status.label}
                        </span>
                        <Button
                        className="bg-white/10 text-slate-100 hover:bg-white/15"
                        onClick={() =>
                            setSelectedInvoice({
                            invoiceNumber,
                            pickupLabel,
                            request,
                            restaurantName,
                            })
                        }
                        type="button"
                        >
                        <FileText aria-hidden="true" />
                        View invoice
                        </Button>
                    </div>
                    </div>
                </li>
                );
            })}
            </ul>
        )}

        <InvoiceDetailModal item={selectedInvoice} onClose={() => setSelectedInvoice(null)} />
        </section>
    );
}