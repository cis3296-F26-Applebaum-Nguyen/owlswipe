"use client";

import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { cancelPayment, refreshPayment, resumePayment, type PaymentResult } from "@/app/(dashboard)/payments/actions";
import { PendingPickupDetailsCard, PickupDetailsCard } from "@/components/orders/pickup-details";
import { Button } from "@/components/ui/button";
import { type DeclineReason, declineReasonLabel, type OrderStatus, type PickupDetails } from "@/lib/orders";
import type { PaymentSession } from "@/lib/stripe/payments";
import { cn, formatCents } from "@/lib/utils";

export type PaymentReturnOrder = {
  status: OrderStatus;
  declineReason?: DeclineReason;
  declineNote?: string;
  pickupDetails?: PickupDetails;
};

type Props = {
  id: string;
  purpose: PaymentSession["purpose"];
  amountInCents: number;
  status: PaymentSession["status"];
  order?: PaymentReturnOrder | null;
  returnedFromCancel?: boolean;
  delayed?: boolean;
};

type DisplayPhase =
  | "pending"
  | "waiting_seller"
  | "seller_accepted"
  | "order_declined"
  | "order_reported"
  | "capturing"
  | "succeeded"
  | "cancelling"
  | "cancelled";

const POLL_INTERVAL_MS = 3000;

function resolvePhase(status: PaymentSession["status"], order?: PaymentReturnOrder | null): DisplayPhase {
  if (status === "succeeded") {
    if (order?.status === "confirmed") return "seller_accepted";
    return "succeeded";
  }
  if (status === "cancelled") return order?.status === "declined" ? "order_declined" : "cancelled";
  if (status === "capturing") return "capturing";
  if (status === "cancelling") return "cancelling";
  if (status === "authorized") {
    if (order?.status === "confirmed") return "seller_accepted";
    if (order?.status === "declined") return "order_declined";
    if (order?.status === "reported") return "order_reported";
    if (order?.status === "completed") return "succeeded";
    return "waiting_seller";
  }
  return "pending";
}

function shouldPoll(phase: DisplayPhase, returnedFromCancel: boolean, hasPickupDetails: boolean) {
  if (phase === "waiting_seller" || phase === "capturing" || phase === "cancelling") return true;
  if (phase === "seller_accepted" && !hasPickupDetails) return true;
  if (phase === "pending" && !returnedFromCancel) return true;
  return false;
}

const phaseCopy: Record<
  DisplayPhase,
  {
    title: string;
    badge: string;
    badgeClass: string;
    cardClass: string;
    icon: "spinner" | "clock" | "check" | "cancel";
  }
> = {
  pending: {
    title: "Confirming payment",
    badge: "Checking status",
    badgeClass: "bg-muted text-muted-foreground ring-border",
    cardClass: "border-border",
    icon: "spinner",
  },
  waiting_seller: {
    title: "Payment reserved",
    badge: "Waiting for seller",
    badgeClass: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-200 dark:ring-amber-400/30",
    cardClass: "border-amber-200/80 dark:border-amber-400/25",
    icon: "clock",
  },
  seller_accepted: {
    title: "Seller accepted your order",
    badge: "Accepted",
    badgeClass: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-200 dark:ring-emerald-400/30",
    cardClass: "border-emerald-300/80 dark:border-emerald-400/30",
    icon: "check",
  },
  capturing: {
    title: "Completing payment",
    badge: "Updating",
    badgeClass: "bg-muted text-muted-foreground ring-border",
    cardClass: "border-border",
    icon: "spinner",
  },
  succeeded: {
    title: "Payment completed",
    badge: "Completed",
    badgeClass: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-200 dark:ring-emerald-400/30",
    cardClass: "border-emerald-300/80 dark:border-emerald-400/30",
    icon: "check",
  },
  cancelling: {
    title: "Cancelling payment",
    badge: "Updating",
    badgeClass: "bg-muted text-muted-foreground ring-border",
    cardClass: "border-border",
    icon: "spinner",
  },
  order_declined: {
    title: "Order declined",
    badge: "Declined",
    badgeClass: "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-200 dark:ring-rose-400/30",
    cardClass: "border-rose-200/80 dark:border-rose-400/25",
    icon: "cancel",
  },
  order_reported: {
    title: "Problem reported",
    badge: "Paused",
    badgeClass: "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-200 dark:ring-rose-400/30",
    cardClass: "border-rose-200/80 dark:border-rose-400/25",
    icon: "cancel",
  },
  cancelled: {
    title: "Payment cancelled",
    badge: "Cancelled",
    badgeClass: "bg-muted text-muted-foreground ring-border",
    cardClass: "border-border",
    icon: "cancel",
  },
};

export function PaymentStatusView({
  id,
  purpose,
  amountInCents,
  status,
  order,
  returnedFromCancel = false,
  delayed = false,
}: Props) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const pollingRef = useRef(false);

  const phase = resolvePhase(status, order);
  const hasPickupDetails = Boolean(order?.pickupDetails);
  const autoPoll = shouldPoll(phase, returnedFromCancel, hasPickupDetails);
  const bodyKey = `${phase}-${hasPickupDetails ? "ready" : "pending"}`;
  const copy = phaseCopy[phase];
  const heading = phase === "pending" && returnedFromCancel ? "Payment not yet confirmed" : copy.title;

  useEffect(() => {
    if (!autoPoll) return;

    const tick = async () => {
      if (document.visibilityState !== "visible" || pollingRef.current) return;
      pollingRef.current = true;
      try {
        if (phase === "pending" || phase === "capturing" || phase === "cancelling") {
          await refreshPayment(id);
        }
        router.refresh();
      } catch {
        // Keep polling quietly on transient hiccups.
      } finally {
        pollingRef.current = false;
      }
    };

    const timer = setInterval(tick, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [autoPoll, id, phase, router]);

  function run(action: (paymentId: string) => Promise<PaymentResult>) {
    startTransition(async () => {
      setError(undefined);
      try {
        const result = await action(id);
        if (result.error) setError(result.error);
        else if (result.url) window.location.assign(result.url);
        else router.refresh();
      } catch {
        setError("Connection interrupted. Please try again.");
      }
    });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div
        className="animate-in fade-in slide-in-from-bottom-1 flex flex-wrap items-center justify-between gap-3 duration-300"
        key={`heading-${phase}`}
      >
        <h1 className="text-4xl font-extrabold tracking-[-0.035em]">{heading}</h1>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 transition-colors duration-300",
            copy.badgeClass,
          )}
        >
          {copy.icon === "spinner" ? (
            <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
          ) : copy.icon === "clock" ? (
            <Clock aria-hidden="true" className="size-3.5" />
          ) : copy.icon === "check" ? (
            <CheckCircle2 aria-hidden="true" className="size-3.5" />
          ) : (
            <XCircle aria-hidden="true" className="size-3.5" />
          )}
          {copy.badge}
        </span>
      </div>

      <div
        className={cn(
          "space-y-4 rounded-xl border bg-card p-6 transition-colors duration-300",
          copy.cardClass,
        )}
      >
        <p className="text-3xl font-bold tabular-nums">{formatCents(amountInCents)}</p>

        <div
          className="animate-in fade-in slide-in-from-bottom-1 space-y-4 duration-300"
          key={`body-${bodyKey}`}
        >
          <p className="text-muted-foreground">
            {phase === "waiting_seller"
              ? "Your payment is reserved and sent to the seller. This page will update automatically as soon as they respond. You're charged only if the seller accepts it."
              : phase === "seller_accepted"
                ? "The seller accepted and your payment went through! Open Orders to chat and see the GrubHub pickup details once they place it."
                : phase === "succeeded"
                  ? purpose === "deposit"
                    ? "Your deposit has been added to your wallet."
                    : "Your pickup and payment are complete."
                  : phase === "order_declined"
                    ? "The seller declined this order. Your payment hold has been released and you weren't charged."
                    : phase === "cancelled"
                      ? "This payment was cancelled. Any reservation has been released."
                      : phase === "order_reported"
                        ? "A problem was reported on this order. Payment completion is paused."
                        : returnedFromCancel
                          ? "You returned from Stripe without completing payment. You can continue below or cancel this attempt to release the reservation."
                          : "Checking your payment with Stripe. This page updates automatically—no need to start another payment."}
          </p>

          {phase === "seller_accepted" ? (
            order?.pickupDetails ? (
              <PickupDetailsCard details={order.pickupDetails} forBuyer />
            ) : (
              <PendingPickupDetailsCard />
            )
          ) : null}

          {phase === "order_declined" && order?.declineReason ? (
            <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900 ring-1 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-400/30">
              <p className="font-medium">{declineReasonLabel(order.declineReason)}</p>
              {order.declineNote ? (
                <p className="mt-1 text-rose-800 dark:text-rose-200">&ldquo;{order.declineNote}&rdquo;</p>
              ) : null}
            </div>
          ) : null}

          {autoPoll ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
              <span className="relative flex size-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/60 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-primary" />
              </span>
              {phase === "waiting_seller"
                ? "Listening for seller response…"
                : phase === "seller_accepted"
                  ? "Waiting for GrubHub pickup details…"
                  : "Updating status automatically…"}
            </p>
          ) : null}

          {delayed ? (
            <p className="text-sm text-muted-foreground" role="status">
              Confirmation is taking a little longer than usual—checking automatically.
            </p>
          ) : null}

          {phase === "pending" ? (
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => run(resumePayment)}>
                Continue payment
              </Button>
              <Button disabled={busy} onClick={() => run(cancelPayment)} variant="ghost">
                Cancel payment
              </Button>
            </div>
          ) : phase === "seller_accepted" ? (
            <Button asChild>
              <Link href="/orders#bought">Go to your order</Link>
            </Button>
          ) : null}

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">Test mode only. No real money is moved.</p>
      <Link
        className="font-semibold text-primary hover:underline"
        href={purpose === "deposit" ? "/balance" : "/orders"}
      >
        {purpose === "deposit" ? "Back to balance" : "View orders"}
      </Link>
    </div>
  );
}
