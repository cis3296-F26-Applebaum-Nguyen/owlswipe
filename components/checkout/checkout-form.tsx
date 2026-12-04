"use client";

import { CreditCard, DollarSign, Lock, Wallet } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useActionState, useState } from "react";

import type { PlaceOrderState } from "@/app/(dashboard)/checkout/actions";
import { Button } from "@/components/ui/button";
import { cn, formatCents } from "@/lib/utils";

// Pay places the order (see placeOrder). TODO(stripe): No payment is collected yet. Once there's a publishable key and a
// PaymentIntent route (capture_method: "manual", so the charge is held until pickup),
// replace the express buttons with Stripe's Express Checkout Element and the
// card fields with the Payment Element. Never collect raw card numbers in our own inputs.

type Method = "card" | "cashapp" | "balance";

const methods: { id: Method; label: string; icon: ReactNode }[] = [
  { id: "card", label: "Card", icon: <CreditCard aria-hidden="true" className="size-4" /> },
  { id: "cashapp", label: "Cash App Pay", icon: <DollarSign aria-hidden="true" className="size-4" /> },
  { id: "balance", label: "OwlSwipe balance", icon: <Wallet aria-hidden="true" className="size-4" /> },
];

// Wallets Stripe's Express Checkout Element shows in the US. Each only appears
// when the buyer's browser or device supports it.
const expressWallets = [
  { label: "Apple Pay", className: "bg-black text-white ring-white/20 hover:bg-neutral-900" },
  { label: "Google Pay", className: "bg-black text-white ring-white/20 hover:bg-neutral-900" },
  { label: "Link", className: "bg-[#00d66f] text-[#011e0f] ring-transparent hover:bg-[#00c264]" },
  { label: "Amazon Pay", className: "bg-[#ffd814] text-black ring-transparent hover:bg-[#f7ca00]" },
];

const inputClass =
  "h-10 w-full rounded-md bg-card px-3 text-sm ring-1 ring-input placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring";

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("grid gap-1.5 text-xs font-medium text-foreground", className)}>
      {label}
      {children}
    </label>
  );
}

type Props = {
  totalInCents: number;
  balanceInCents: number | null;
  /** What's being bought, sent with the form and checked again on the server. */
  order: { listingId: string; pickup: string; details: string };
  /** The placeOrder server action, passed in by the page. */
  action: (previous: PlaceOrderState, formData: FormData) => Promise<PlaceOrderState>;
};

export function CheckoutForm({ totalInCents, balanceInCents, order, action }: Props) {
  const [method, setMethod] = useState<Method>("card");
  const [state, formAction, pending] = useActionState(action, {});
  const notEnoughBalance = method === "balance" && balanceInCents !== null && balanceInCents < totalInCents;
  const balanceUnavailable = method === "balance" && balanceInCents === null;

  return (
    <form action={formAction} className="space-y-6 rounded-xl bg-card p-5 ring-1 ring-border">
      <input name="listingId" type="hidden" value={order.listingId} />
      <input name="pickup" type="hidden" value={order.pickup} />
      <input name="order" type="hidden" value={order.details} />
      <section className="space-y-3">
        <h2 className="font-semibold">Express checkout</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {expressWallets.map((wallet) => (
            <button
              className={cn("h-11 rounded-md text-sm font-semibold ring-1 transition-colors", wallet.className)}
              disabled={pending}
              key={wallet.label}
              type="submit"
            >
              {wallet.label}
            </button>
          ))}
        </div>
      </section>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-muted" />
        or pay another way
        <span className="h-px flex-1 bg-muted" />
      </div>

      <section className="space-y-4">
        <h2 className="font-semibold">Payment method</h2>

        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment method">
          {methods.map(({ id, label, icon }) => (
            <button
              aria-checked={method === id}
              className={cn(
                "flex flex-col items-start gap-1.5 rounded-lg p-3 text-left text-sm ring-1 transition-colors",
                method === id
                  ? "bg-primary/15 font-semibold text-foreground ring-2 ring-primary"
                  : "bg-card text-foreground ring-border hover:bg-muted",
              )}
              key={id}
              onClick={() => setMethod(id)}
              role="radio"
              type="button"
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        {method === "card" ? (
          <div className="grid grid-cols-2 gap-3">
            <Field className="col-span-2" label="Card number">
              <input autoComplete="off" className={inputClass} inputMode="numeric" placeholder="1234 1234 1234 1234" />
            </Field>
            <Field label="Expiration date">
              <input autoComplete="off" className={inputClass} inputMode="numeric" placeholder="MM / YY" />
            </Field>
            <Field label="Security code">
              <input autoComplete="off" className={inputClass} inputMode="numeric" placeholder="CVC" />
            </Field>
            <Field label="Country">
              <select className={inputClass} defaultValue="US">
                <option value="US">United States</option>
              </select>
            </Field>
            <Field label="ZIP code">
              <input autoComplete="off" className={inputClass} inputMode="numeric" placeholder="19122" />
            </Field>
            <label className="col-span-2 flex items-center gap-2 text-sm text-foreground">
              <input className="size-4 accent-primary" type="checkbox" />
              Save this card for future purchases
            </label>
          </div>
        ) : null}

        {method === "cashapp" ? (
          <p className="rounded-lg bg-muted p-4 text-sm text-foreground">
            After you click Pay, scan the QR code with Cash App (or get sent to Cash App on your phone) to approve the
            payment.
          </p>
        ) : null}

        {method === "balance" ? (
          <div className="rounded-lg bg-muted p-4 text-sm">
            <p className="flex justify-between">
              <span className="text-muted-foreground">Available balance</span>
              <span className="font-semibold tabular-nums">{balanceInCents === null ? "Unavailable" : formatCents(balanceInCents)}</span>
            </p>
            <p className="mt-1 flex justify-between">
              <span className="text-muted-foreground">After this order</span>
              <span className={cn("tabular-nums", notEnoughBalance ? "text-rose-300" : "text-foreground")}>
                {balanceInCents === null ? "Unavailable" : formatCents(balanceInCents - totalInCents)}
              </span>
            </p>
            {balanceUnavailable ? <p className="mt-3 text-muted-foreground">Your balance couldn&apos;t be loaded. Refresh the page to try again.</p> : null}
            {notEnoughBalance ? (
              <p className="mt-3 text-rose-300">
                Not enough balance.{" "}
                <Link className="text-primary underline hover:text-primary" href="/balance#add-funds">
                  Add funds
                </Link>{" "}
                or choose another method.
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      <div className="space-y-3">
        <Button
          className="h-12 w-full bg-primary text-base font-semibold text-foreground hover:bg-primary"
          disabled={notEnoughBalance || balanceUnavailable || pending}
          type="submit"
        >
          <Lock aria-hidden="true" className="size-4" />
          {pending ? "Placing order…" : `Pay ${formatCents(totalInCents)}`}
        </Button>
        {state.error ? (
          <p className="rounded-md bg-rose-50 p-3 text-center text-sm text-rose-900 ring-1 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-400/30" role="alert">
            {state.error}
          </p>
        ) : null}
        <p className="text-center text-xs text-muted-foreground">
          Payments aren&apos;t connected yet: placing the order sends it to the seller without charging you.
        </p>
      </div>
    </form>
  );
}
