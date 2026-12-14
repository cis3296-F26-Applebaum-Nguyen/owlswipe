"use client";

import { Clock } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { refreshPayment, updateOrder } from "@/app/(dashboard)/payments/actions";
import { DemoBadge } from "@/components/marketplace/demo-badge";
import { MessageButton } from "@/components/orders/order-chat";
import { PendingPickupDetailsCard, PickupDetailsCard } from "@/components/orders/pickup-details";
import { Button } from "@/components/ui/button";
import { isDemoSeller } from "@/lib/marketplace";
import { declineReasonLabel, hasPickupDetails, type OrderRequest, orderStatusStyles } from "@/lib/orders";
import { cn, formatCents } from "@/lib/utils";

type Props = {
  request: OrderRequest;
  /** The signed-in buyer, for the chat. */
  userId: string;
  restaurantName: string;
  /** Formatted on the server, since Node and the browser can space time ranges differently. */
  pickupLabel: string;
};

/** One of the user's purchases that's still in progress. */
export function PurchaseCard({ request, userId, restaurantName, pickupLabel }: Props) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const status = orderStatusStyles[request.status];
  const settling = request.paymentStatus === "capturing" || request.paymentStatus === "cancelling";
  const swipes = `${request.swipeCount} ${request.swipeCount === 1 ? "swipe" : "swipes"}`;
  const pickupReady = hasPickupDetails(request);
  const transitionKey = `${request.status}-${settling ? "settling" : "idle"}-${pickupReady ? "pickup" : "wait"}`;

  function run(action: () => Promise<{ error?: string }>) {
    startTransition(async () => {
      setError(undefined);
      try {
        const result = await action();
        if (result.error) setError(result.error);
        router.refresh();
      } catch {
        setError("Connection interrupted. Refresh and retry this action.");
      }
    });
  }

  return (
    <li className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-border transition-colors duration-300">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {restaurantName} · {swipes} for {formatCents(request.totalPriceInCents)}
            {isDemoSeller(request.sellerId) ? <DemoBadge /> : null}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock aria-hidden="true" className="size-3.5" />
            {pickupLabel}
          </p>
        </div>
        <span
          className={cn(
            "animate-in fade-in rounded-full px-2.5 py-1 text-xs font-semibold ring-1 transition-colors duration-300",
            status.className,
          )}
          key={`badge-${transitionKey}`}
        >
          {settling ? "Payment updating" : status.label}
        </span>
      </div>

      <p className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm">{request.orderDetails}</p>

      <div className="animate-in fade-in slide-in-from-bottom-1 space-y-3 duration-300" key={transitionKey}>
        {settling ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Your request was saved. Payment is updating.</p>
            <Button
              disabled={busy}
              onClick={() =>
                run(() =>
                  request.paymentStatus === "capturing" && request.paymentId
                    ? refreshPayment(request.paymentId)
                    : updateOrder({ orderId: request.id, action: "cancel" }),
                )
              }
              variant="outline"
            >
              Retry payment update
            </Button>
          </div>
        ) : request.status === "payment_pending" ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Finish authorizing your payment in Stripe, or cancel this checkout to release the listing.
            </p>
            {request.paymentId ? (
              <Link
                className="inline-block text-sm font-semibold text-primary underline"
                href={`/payments/return?payment=${request.paymentId}` as Route}
              >
                Continue or cancel payment
              </Link>
            ) : null}
          </div>
        ) : request.status === "declined" ? (
          <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-900 ring-1 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-400/30">
            <p className="font-medium">
              {request.declineReason ? declineReasonLabel(request.declineReason) : "Declined by the seller"}
            </p>
            {request.declineNote ? (
              <p className="mt-1 text-rose-800 dark:text-rose-200">&ldquo;{request.declineNote}&rdquo;</p>
            ) : null}
          </div>
        ) : request.status === "confirmed" ? (
          <>
            {request.pickupDetails ? (
              <PickupDetailsCard details={request.pickupDetails} forBuyer />
            ) : request.pickupReference ? (
              <p className="rounded-md border border-border p-3 text-sm">
                <strong>Pickup details: </strong>
                {request.pickupReference}
              </p>
            ) : (
              <PendingPickupDetailsCard />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <MessageButton
                chat={{ orderId: request.id, otherParty: "seller", canSend: true, restaurantName, pickupLabel }}
                userId={userId}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              The seller accepted and your payment went through. Pick up your meal at your pickup time. Orders that
              aren&apos;t picked up aren&apos;t refunded.
            </p>
          </>
        ) : request.status === "reported" ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              A problem was reported on this order. Contact the seller or the project team.
            </p>
            <MessageButton
              chat={{ orderId: request.id, otherParty: "seller", canSend: false, restaurantName, pickupLabel }}
              userId={userId}
            />
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Your payment is on hold until the seller responds. You&apos;re charged when they accept, and you can chat
              with them then.
            </p>
            <Button
              disabled={busy}
              onClick={() => run(() => updateOrder({ orderId: request.id, action: "cancel" }))}
              variant="ghost"
            >
              Cancel order and release payment
            </Button>
          </div>
        )}
      </div>

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}
