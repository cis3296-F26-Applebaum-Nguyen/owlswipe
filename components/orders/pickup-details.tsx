"use client";

import { Clock, Receipt } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";

import { sendPickupDetails } from "@/app/(dashboard)/orders/actions";
import { Button } from "@/components/ui/button";
import { PICKUP_DETAIL_MAX_LENGTH, type PickupDetails } from "@/lib/orders";

/** The GrubHub order number and name, pinned on the order card for both sides. */
export function PickupDetailsCard({ details, forBuyer }: { details: PickupDetails; forBuyer: boolean }) {
  return (
    <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-400/30">
      <p className="flex items-center gap-1.5 font-semibold">
        <Receipt aria-hidden="true" className="size-4" />
        {forBuyer ? "Give this at the counter" : "Sent to the buyer"}
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        <div>
          <dt className="text-xs opacity-75">GrubHub order</dt>
          <dd className="font-mono text-base font-semibold">#{details.orderNumber}</dd>
        </div>
        <div>
          <dt className="text-xs opacity-75">Name on the order</dt>
          <dd className="text-base font-semibold">{details.name}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Shown to the buyer after the seller accepts, while waiting for the GrubHub order number and name. */
export function PendingPickupDetailsCard() {
  return (
    <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-400/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-semibold">
          <Clock aria-hidden="true" className="size-4" />
          Pickup details pending
        </p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-400/20 dark:text-amber-100">
          <span className="size-1.5 animate-pulse rounded-full bg-amber-600 dark:bg-amber-300" aria-hidden="true" />
          Waiting on seller
        </span>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        <div>
          <dt className="text-xs opacity-75">GrubHub order</dt>
          <dd className="text-sm font-medium opacity-75">Pending…</dd>
        </div>
        <div>
          <dt className="text-xs opacity-75">Name on the order</dt>
          <dd className="text-sm font-medium opacity-75">Pending…</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs opacity-80">
        The seller will send your GrubHub order number and name here once they place your order. They&apos;ll appear
        automatically.
      </p>
    </div>
  );
}

const inputClass =
  "h-9 w-full rounded-md bg-card px-3 text-sm ring-1 ring-input placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring";

/**
 * The seller fills this in after placing the GrubHub order. Saving it pins the details on
 * the order and posts them in the chat. Sending again replaces them (e.g. after a typo).
 */
export function PickupDetailsForm({ orderId, current }: { orderId: string; current?: PickupDetails }) {
  const router = useRouter();
  const [editing, setEditing] = useState(!current);
  const [orderNumber, setOrderNumber] = useState(current?.orderNumber ?? "");
  const [name, setName] = useState(current?.name ?? "");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = await sendPickupDetails(orderId, orderNumber, name);
      if (result.error) {
        setError(result.error);
        return;
      }
      setEditing(false);
      router.refresh();
    });
  }

  if (current && !editing) {
    return (
      <div className="space-y-1.5">
        <PickupDetailsCard details={current} forBuyer={false} />
        <button className="text-xs font-semibold text-primary hover:underline" onClick={() => setEditing(true)} type="button">
          Fix a typo
        </button>
      </div>
    );
  }

  return (
    <form className="space-y-2 rounded-lg bg-muted p-3" onSubmit={submit}>
      <p className="text-sm font-medium">Placed the GrubHub order? Send the buyer what to say at the counter.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-medium">
          GrubHub order number
          <input
            className={inputClass}
            maxLength={PICKUP_DETAIL_MAX_LENGTH + 1}
            onChange={(event) => setOrderNumber(event.target.value)}
            placeholder="e.g. 4821"
            required
            value={orderNumber}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Name on the order
          <input
            className={inputClass}
            maxLength={PICKUP_DETAIL_MAX_LENGTH}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. John"
            required
            value={name}
          />
        </label>
      </div>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button disabled={pending || !orderNumber.trim() || !name.trim()} size="sm" type="submit">
          {pending ? "Sending…" : "Send to buyer"}
        </Button>
        {current ? (
          <Button onClick={() => setEditing(false)} size="sm" type="button" variant="ghost">
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
