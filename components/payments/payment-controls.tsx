"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelPayment, refreshPayment, resumePayment, type PaymentResult } from "@/app/(dashboard)/payments/actions";
import { Button } from "@/components/ui/button";

export function PaymentControls({ id, pending }: { id: string; pending: boolean }) {
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const router = useRouter();
  function run(action: (id: string) => Promise<PaymentResult>) {
    startTransition(async () => {
      setError(undefined);
      try {
        const result = await action(id);
        if (result.error) setError(result.error);
        else if (result.url) window.location.assign(result.url);
        else router.refresh();
      } catch { setError("Connection interrupted. Please try again."); }
    });
  }
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">
      {pending ? <Button disabled={busy} onClick={() => run(resumePayment)}>Continue payment</Button> : null}
      <Button disabled={busy} onClick={() => run(refreshPayment)} variant="outline">{busy ? "Updating…" : "Refresh payment status"}</Button>
      {pending ? <Button disabled={busy} onClick={() => run(cancelPayment)} variant="ghost">Cancel payment</Button> : null}
    </div>
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
  </div>;
}
