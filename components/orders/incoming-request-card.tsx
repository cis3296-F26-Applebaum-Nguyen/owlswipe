"use client";

import { Check, Clock, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DECLINE_NOTE_MAX_LENGTH,
  type DeclineReason,
  declineReasonLabel,
  declineReasons,
  type OrderRequest,
} from "@/lib/orders";
import { formatCents } from "@/lib/utils";

type Props = {
  request: OrderRequest;
  restaurantName: string;
  /** Formatted on the server, since Node and the browser can space time ranges differently. */
  pickupLabel: string;
};

// TODO: Accept/decline only changes local state. Once orders are in Supabase, save the
// decision with a server action, and release the Stripe hold when an order is declined.
export function IncomingRequestCard({ request, restaurantName, pickupLabel }: Props) {
  const [status, setStatus] = useState(request.status);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState<DeclineReason>();
  const [note, setNote] = useState("");

  const swipes = `${request.swipeCount} ${request.swipeCount === 1 ? "swipe" : "swipes"}`;

  return (
    <li className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-border">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">
            {restaurantName} · {swipes} for {formatCents(request.totalPriceInCents)}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock aria-hidden="true" className="size-3.5" />
            {pickupLabel} · for {request.buyerFirstName}
          </p>
        </div>
        {status === "accepted" ? (
          <span className="rounded-full bg-emerald-50 dark:bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-200 ring-1 ring-emerald-200 dark:ring-emerald-400/30">
            Accepted
          </span>
        ) : status === "declined" ? (
          <span className="rounded-full bg-rose-50 dark:bg-rose-400/10 px-2.5 py-1 text-xs font-semibold text-rose-800 dark:text-rose-200 ring-1 ring-rose-200 dark:ring-rose-400/30">
            Declined{reason ? ` · ${declineReasonLabel(reason)}` : ""}
          </span>
        ) : null}
      </div>

      <div>
        <p className="text-xs font-medium text-muted-foreground">Order</p>
        <p className="mt-1 whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm">{request.orderDetails}</p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Must fit in <span className="font-semibold text-foreground">{formatCents(request.budgetInCents)}</span> ({swipes}).
          Check the price in GrubHub before accepting.
        </p>
      </div>

      {status === "awaiting_seller" && !declining ? (
        <div className="flex gap-2">
          <Button onClick={() => setStatus("accepted")}>
            <Check aria-hidden="true" />
            Accept
          </Button>
          <Button
            variant="outline"
            onClick={() => setDeclining(true)}
          >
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
            if (reason) setStatus("declined");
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
          <p className="text-xs text-muted-foreground">The buyer&apos;s payment hold is released when you decline.</p>
          <div className="flex gap-2">
            <Button className="bg-destructive text-white hover:bg-destructive/90" disabled={!reason} type="submit">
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

      {status === "declined" && note.trim() ? (
        <p className="text-xs text-muted-foreground">Your note: {note.trim()}</p>
      ) : null}
    </li>
  );
}
