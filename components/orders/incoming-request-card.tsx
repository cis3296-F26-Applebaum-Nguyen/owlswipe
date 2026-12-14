"use client";

import { Check, Clock, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { acceptOrder, declineOrder, type RespondState } from "@/app/(dashboard)/orders/actions";
import { updateOrder } from "@/app/(dashboard)/payments/actions";
import { MessageButton } from "@/components/orders/order-chat";
import { PickupDetailsForm } from "@/components/orders/pickup-details";
import { Button } from "@/components/ui/button";
import {
  DECLINE_NOTE_MAX_LENGTH,
  type DeclineReason,
  declineReasonLabel,
  declineReasons,
  type OrderRequest,
  orderStatusStyles,
} from "@/lib/orders";
import { formatCents } from "@/lib/utils";

type Props = {
  request: OrderRequest;
  /** The signed-in seller, for the chat. */
  userId: string;
  restaurantName: string;
  /** Formatted on the server, since Node and the browser can space time ranges differently. */
  pickupLabel: string;
};

/**
 * An order on one of the seller's listings. The seller accepts or declines it; once accepted,
 * they send the GrubHub order details and can chat with the buyer.
 */
export function IncomingRequestCard({ request, userId, restaurantName, pickupLabel }: Props) {
  const router = useRouter();
  const status = request.status;
  const settling = request.paymentStatus === "capturing" || request.paymentStatus === "cancelling";
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState<DeclineReason>();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function respond(action: () => Promise<RespondState>) {
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.error) setError(result.error);
        else setDeclining(false);
        router.refresh();
      } catch {
        setError("Connection interrupted. Refresh and retry this action.");
      }
    });
  }

  function cancelOrder() {
    respond(async () => {
      const result = await updateOrder({ orderId: request.id, action: "cancel" });
      return result.error ? { error: result.error } : {};
    });
  }

  const swipes = `${request.swipeCount} ${request.swipeCount === 1 ? "swipe" : "swipes"}`;
  const transitionKey = `${status}-${settling ? "settling" : "idle"}`;

  return (
    <li className="animate-in fade-in slide-in-from-bottom-1 space-y-4 rounded-xl bg-card p-4 ring-1 ring-border transition-colors duration-300">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">
            {restaurantName} · {swipes} for {formatCents(request.totalPriceInCents)}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock aria-hidden="true" className="size-3.5" />
            {pickupLabel}
            {request.buyerName ? ` · for ${request.buyerName}` : null}
          </p>
        </div>
        {status === "awaiting_seller" && !settling ? null : (
          <span
            className={`animate-in fade-in rounded-full px-2.5 py-1 text-xs font-semibold ring-1 transition-colors duration-300 ${orderStatusStyles[status].className}`}
            key={`badge-${transitionKey}`}
          >
            {settling ? "Payment updating" : orderStatusStyles[status].label}
            {!settling && status === "declined" && request.declineReason
              ? ` · ${declineReasonLabel(request.declineReason)}`
              : ""}
          </span>
        )}
      </div>

      <div>
        <p className="text-xs font-medium text-muted-foreground">Order</p>
        <p className="mt-1 whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm">{request.orderDetails}</p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Must fit in <span className="font-semibold text-foreground">{formatCents(request.budgetInCents)}</span> ({swipes}).
          Check the price in GrubHub before accepting.
        </p>
      </div>

      {status === "reported" ? (
        <p className="text-sm text-muted-foreground">
          A problem was reported on this order. Contact the buyer or the project team.
        </p>
      ) : null}

      {settling ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">The request was saved. Payment is updating.</p>
          <Button
            disabled={pending}
            onClick={request.paymentStatus === "capturing" ? () => respond(() => acceptOrder(request.id)) : cancelOrder}
            variant="outline"
          >
            Retry payment update
          </Button>
        </div>
      ) : (
        <>
          {status === "awaiting_seller" && !declining ? (
            <div className="flex flex-wrap gap-2">
              <Button disabled={pending} onClick={() => respond(() => acceptOrder(request.id))}>
                <Check aria-hidden="true" />
                Accept
              </Button>
              <Button disabled={pending} onClick={() => setDeclining(true)} variant="outline">
                <X aria-hidden="true" />
                Decline
              </Button>
            </div>
          ) : null}

          {status === "awaiting_seller" && declining ? (
            <form
              className="space-y-3 rounded-lg bg-muted p-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (reason) respond(() => declineOrder(request.id, reason, note));
              }}
            >
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-medium">Why are you declining?</legend>
                {declineReasons.map((option) => (
                  <label className="flex items-center gap-2 text-sm text-foreground" key={option.value}>
                    <input
                      checked={reason === option.value}
                      className="size-4 accent-primary"
                      name={`reason-${request.id}`}
                      onChange={() => setReason(option.value)}
                      type="radio"
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>
              <label className="grid gap-1.5 text-sm">
                <span className="text-foreground">
                  Note to the buyer <span className="text-muted-foreground">(optional)</span>
                </span>
                <textarea
                  className="min-h-16 rounded-md bg-card p-2.5 text-sm ring-1 ring-input placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring"
                  maxLength={DECLINE_NOTE_MAX_LENGTH}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="e.g. Large lemonade puts it over. Medium would fit."
                  value={note}
                />
              </label>
              <p className="text-xs text-muted-foreground">
                The buyer&apos;s payment hold is released when you decline. Accepting charges it.
              </p>
              <div className="flex gap-2">
                <Button
                  className="bg-destructive text-white hover:bg-destructive/90"
                  disabled={!reason || pending}
                  type="submit"
                >
                  Decline order
                </Button>
                <Button
                  className="text-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => setDeclining(false)}
                  type="button"
                  variant="ghost"
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : null}

          {status === "confirmed" ? (
            <>
              <PickupDetailsForm current={request.pickupDetails} orderId={request.id} />
              <div className="flex flex-wrap items-center gap-2">
                <MessageButton
                  chat={{ orderId: request.id, otherParty: "buyer", canSend: true, restaurantName, pickupLabel }}
                  userId={userId}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                You accepted and the buyer&apos;s payment went through to your balance.
              </p>
            </>
          ) : null}

          {status === "reported" ? (
            <div className="flex flex-wrap items-center gap-2">
              <MessageButton
                chat={{ orderId: request.id, otherParty: "buyer", canSend: false, restaurantName, pickupLabel }}
                userId={userId}
              />
              {request.paymentStatus === "authorized" ? (
                <Button disabled={pending} onClick={cancelOrder} variant="outline">
                  Cancel order and release payment
                </Button>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}
