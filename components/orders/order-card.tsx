"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Route } from "next";
import { updateOrder } from "@/app/(dashboard)/payments/actions";
import { Button } from "@/components/ui/button";
import { declineReasons, orderStatusStyles, type OrderRequest, type DeclineReason } from "@/lib/orders";
import { cn, formatCents } from "@/lib/utils";

export function OrderCard({ request, seller, restaurantName, pickupLabel }: { request: OrderRequest; seller: boolean; restaurantName: string; pickupLabel: string }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState<DeclineReason>("other");
  const [note, setNote] = useState("");
  const [pickup, setPickup] = useState(request.pickupReference ?? "");
  const status = orderStatusStyles[request.status];
  const settling = request.paymentStatus === "capturing" || request.paymentStatus === "cancelling";
  function act(action: "accept" | "decline" | "pickup" | "complete" | "cancel" | "report") {
    startTransition(async () => {
      setError(undefined);
      try {
        const result = await updateOrder({ orderId: request.id, action, note: action === "pickup" ? pickup : note, reason });
        if (result.error) setError(result.error);
        router.refresh();
      } catch { setError("Connection interrupted. Refresh and retry this action."); }
    });
  }
  return <li className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-border">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="font-semibold">{restaurantName} · {request.swipeCount} {request.swipeCount === 1 ? "swipe" : "swipes"} · {formatCents(request.totalPriceInCents)}</p><p className="mt-1 text-sm text-muted-foreground">{pickupLabel}</p></div>
      <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold ring-1", status.className)}>{settling ? "Payment updating" : status.label}</span>
    </div>
    <p className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm">{request.orderDetails}</p>
    <p className="text-xs text-muted-foreground">Food budget: {formatCents(request.budgetInCents)}</p>
    {request.pickupReference ? <p className="rounded-md border border-border p-3 text-sm"><strong>Pickup details: </strong>{request.pickupReference}</p> : null}
    {request.status === "reported" ? <p className="text-sm text-muted-foreground">A problem was reported. Payment completion is paused. Contact the seller or the project team; the seller can cancel and release the reservation.</p> : null}
    {settling ? <div className="space-y-2"><p className="text-sm text-muted-foreground">The request was saved. Payment is updating.</p>{!seller || request.paymentStatus === "cancelling" ? <Button disabled={busy} onClick={() => act(request.paymentStatus === "capturing" ? "complete" : "cancel")}>Retry payment update</Button> : null}</div> : <>
      {seller && request.status === "awaiting_seller" ? <div className="flex gap-2"><Button disabled={busy} onClick={() => act("accept")}>Accept</Button><Button disabled={busy} variant="outline" onClick={() => setDeclining(!declining)}>Decline</Button></div> : null}
      {seller && declining ? <form className="space-y-3 rounded-lg bg-muted p-3" onSubmit={(event) => { event.preventDefault(); act("decline"); }}>
        <label className="grid gap-1 text-sm">Reason<select className="rounded-md border border-input bg-card p-2" value={reason} onChange={(event) => setReason(event.target.value as DeclineReason)}>{declineReasons.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Note (optional)<textarea className="rounded-md border border-input bg-card p-2" maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} /></label>
        <Button disabled={busy} type="submit">Decline and release payment</Button>
      </form> : null}
      {seller && request.status === "accepted" ? <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); act("pickup"); }}>
        <label className="grid gap-1 text-sm">GrubHub pickup name and order number<input className="rounded-md border border-input bg-background p-2" required maxLength={200} value={pickup} onChange={(event) => setPickup(event.target.value)} /></label>
        <Button disabled={busy} variant="outline" type="submit">Save pickup details</Button>
      </form> : null}
      {!seller && request.status === "payment_pending" && request.paymentId ? <Link className="inline-block font-semibold text-primary underline" href={`/payments/return?payment=${request.paymentId}` as Route}>Continue or cancel payment</Link> : null}
      {!seller && request.status === "accepted" ? <div className="space-y-2"><div className="flex flex-wrap gap-2"><Button disabled={busy || !request.pickupReference} onClick={() => act("complete")}>Confirm pickup and pay</Button><Button disabled={busy} variant="outline" onClick={() => act("report")}>Report a problem</Button></div><p className="text-xs text-muted-foreground">Confirm only after collecting your meal. This completes payment and credits the seller.</p></div> : null}
      {(seller || request.status === "awaiting_seller") && ["payment_pending", "awaiting_seller", "accepted", "reported"].includes(request.status) ? <Button disabled={busy} variant="ghost" onClick={() => act("cancel")}>Cancel order and release payment</Button> : null}
    </>}
    {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
  </li>;
}
