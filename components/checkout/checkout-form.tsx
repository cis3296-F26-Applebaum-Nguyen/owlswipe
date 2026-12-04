"use client";

import { CreditCard, Lock, Wallet } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";

import { startPayment } from "@/app/(dashboard)/payments/actions";
import { Button } from "@/components/ui/button";
import { cn, formatCents } from "@/lib/utils";

type Props = {
  listingId: string;
  pickupAt: string;
  orderDetails: string;
  totalInCents: number;
  balanceInCents: number | null;
  /** Stripe card authorizations are limited to pickups within four days. */
  cardCheckoutAllowed?: boolean;
};

export function CheckoutForm({
  listingId,
  pickupAt,
  orderDetails,
  totalInCents,
  balanceInCents,
  cardCheckoutAllowed = true,
}: Props) {
  const [method, setMethod] = useState<"card" | "wallet">(cardCheckoutAllowed ? "card" : "wallet");
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const requestId = useRef<string | null>(null);
  const unavailable = method === "wallet" && balanceInCents === null;
  const insufficient = method === "wallet" && balanceInCents !== null && balanceInCents < totalInCents;
  const cardDisallowed = method === "card" && !cardCheckoutAllowed;

  return (
    <form
      className="space-y-6 rounded-xl bg-card p-5 ring-1 ring-border"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          setError(undefined);
          requestId.current ??= crypto.randomUUID();
          try {
            const result = await startPayment({
              purpose: "purchase",
              requestId: requestId.current,
              listingId,
              pickupAt,
              orderDetails,
              method,
            });
            if (result.error) {
              if (result.resetRequestId) requestId.current = null;
              setError(result.error);
            } else if (result.url) {
              window.location.assign(result.url);
            }
          } catch {
            setError("Connection interrupted. Retry this payment or check Orders before starting another.");
          }
        });
      }}
    >
      <div className="space-y-2">
        <h2 className="font-semibold">Payment method</h2>
        <p className="text-xs text-muted-foreground">Test mode only. Use a Stripe test card, not a real card.</p>
      </div>

      <fieldset className="space-y-4" disabled={busy}>
        <legend className="sr-only">Choose a payment method</legend>
        <div className="grid grid-cols-2 gap-3">
          {(["card", "wallet"] as const).map((value) => (
            <label
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-lg p-3 text-sm ring-1",
                method === value ? "bg-primary/10 ring-primary" : "ring-border",
              )}
              key={value}
            >
              <input
                checked={method === value}
                className="accent-primary"
                name="method"
                onChange={() => {
                  setMethod(value);
                  requestId.current = null;
                  setError(undefined);
                }}
                type="radio"
                value={value}
              />
              {value === "card" ? (
                <CreditCard aria-hidden="true" className="size-4" />
              ) : (
                <Wallet aria-hidden="true" className="size-4" />
              )}
              {value === "card" ? "Card" : "OwlSwipe balance"}
            </label>
          ))}
        </div>

        {method === "card" ? (
          cardDisallowed ? (
            <p className="rounded-lg bg-muted p-4 text-sm text-foreground">
              Card checkout is available within four days of pickup. Choose{" "}
              <strong>OwlSwipe balance</strong> or pick an earlier pickup slot.
            </p>
          ) : (
            <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
              Continue to Stripe to securely authorize your test payment. Your card is charged after you confirm
              pickup. Card checkout is available within four days of pickup.
            </p>
          )
        ) : (
          <div className="space-y-2 rounded-lg bg-muted p-4 text-sm">
            <p className="flex justify-between gap-3">
              <span>Available balance</span>
              <strong>{balanceInCents === null ? "Unavailable" : formatCents(balanceInCents)}</strong>
            </p>
            {unavailable ? (
              <p>Your balance couldn&apos;t be loaded. Refresh the page to try again.</p>
            ) : insufficient ? (
              <p>
                Not enough balance.{" "}
                <Link className="text-primary underline" href="/balance#add-funds">
                  Add funds
                </Link>{" "}
                or pay by card.
              </p>
            ) : (
              <p className="text-muted-foreground">
                {formatCents(totalInCents)} will be reserved until pickup. Cancelled or declined orders release that
                reservation.
              </p>
            )}
          </div>
        )}

        <Button
          className="h-12 w-full"
          disabled={busy || unavailable || insufficient || cardDisallowed}
          type="submit"
        >
          <Lock aria-hidden="true" />
          {busy ? "Preparing payment…" : `Pay ${formatCents(totalInCents)}`}
        </Button>
      </fieldset>

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Card details are entered on Stripe. OwlSwipe never receives your card number.
      </p>
    </form>
  );
}
