"use client";

import { useRef, useState, useTransition } from "react";
import { startPayment } from "@/app/(dashboard)/payments/actions";
import { Button } from "@/components/ui/button";
import { parsePriceToCents } from "@/lib/listings";

export function DepositForm() {
  const [amount, setAmount] = useState("10.00");
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const requestId = useRef<string | null>(null);
  return <form className="space-y-3" onSubmit={(event) => {
    event.preventDefault();
    const cents = parsePriceToCents(amount);
    if (cents === undefined || cents < 500 || cents > 10000) { setError("Enter an amount between $5 and $100."); return; }
    requestId.current ??= crypto.randomUUID();
    startTransition(async () => {
      setError(undefined);
      try {
        const result = await startPayment({ purpose: "deposit", requestId: requestId.current, amountInCents: cents });
        if (result.error) {
          if (result.resetRequestId) requestId.current = null;
          setError(result.error);
        } else if (result.url) {
          window.location.assign(result.url);
        }
      } catch { setError("Connection interrupted. Retry the same deposit to avoid a duplicate payment."); }
    });
  }}>
    <label className="grid max-w-xs gap-1.5 text-sm font-medium">Amount (USD)
      <input className="h-10 rounded-md border border-input bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring" inputMode="decimal" value={amount} disabled={busy} onChange={(event) => { setAmount(event.target.value); requestId.current = null; }} aria-describedby="deposit-help" />
    </label>
    <Button disabled={busy} type="submit">{busy ? "Opening Stripe…" : "Add funds"}</Button>
    <p className="text-xs text-muted-foreground" id="deposit-help">$5–$100 per deposit. Test mode only; use Stripe test cards. Funds appear after payment is confirmed.</p>
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
  </form>;
}
