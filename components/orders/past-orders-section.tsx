"use client";

import { Clock, FileText } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { formatInvoiceNumber, type OrderInvoiceItem } from "@/lib/invoices";
import { orderStatusStyles } from "@/lib/orders";

import { MessageButton } from "./order-chat";
import { cn, formatCents } from "@/lib/utils";

import { InvoiceDetailModal } from "./invoice-detail-modal";

export type PastOrderEntry = {
    pickupLabel: string;
    request: OrderInvoiceItem["request"];
    restaurantName: string;
    /** Whether the signed-in user sold or bought this order. */
    role: "sold" | "bought";
    };

    type Props = {
    orders: PastOrderEntry[];
    /** The signed-in user, for the chat history. */
    userId: string;
};


export function PastOrdersSection({ orders, userId }: Props) {
    const [selectedInvoice, setSelectedInvoice] = useState<OrderInvoiceItem | null>(null);

    return (
        <section aria-labelledby="past-orders-heading" className="scroll-mt-6 space-y-4">
        <div>
            <h2 className="text-xl font-semibold" id="past-orders-heading">
            Past orders
            </h2>
            <p className="text-sm text-muted-foreground">
            Order history, current status, invoice numbers, and detailed invoices.
            </p>
        </div>

        {orders.length === 0 ? (
            <p className="rounded-xl border border-dashed border-input p-6 text-center text-sm text-muted-foreground">
            No past orders yet.
            </p>
        ) : (
            <ul className="grid gap-3">
            {orders.map(({ pickupLabel, request, restaurantName, role }) => {
                const invoiceNumber = formatInvoiceNumber(request);
                const status = orderStatusStyles[request.status];

                return (
                <li
                    className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-border"
                    key={request.id}
                >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">
                            {restaurantName} · {formatCents(request.totalPriceInCents)}
                        </p>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                            {role === "sold" ? "For sale by me" : "Purchased by me"}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">{invoiceNumber}</span>
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Clock aria-hidden="true" className="size-3.5" />
                        {pickupLabel}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <span
                        className={cn(
                            "rounded-full px-2.5 py-1 text-xs font-semibold ring-1",
                            status.className,
                        )}
                        >
                        {status.label}
                        </span>
                        <Button
                        variant="outline"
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
                        {/* Declined orders never had a chat; others keep theirs, read-only. */}
                        {request.status === "declined" ? null : (
                            <MessageButton
                            chat={{
                                orderId: request.id,
                                otherParty: role === "sold" ? "buyer" : "seller",
                                canSend: false,
                                restaurantName,
                                pickupLabel,
                            }}
                            userId={userId}
                            />
                        )}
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