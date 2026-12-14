"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

const POLL_INTERVAL_MS = 4000;

function isUserEditing() {
  const tag = document.activeElement?.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/**
 * Quietly keeps the Orders page in sync while the user has open orders or active listings,
 * pausing when the tab is hidden or while they're typing into a form.
 */
export function OrdersAutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (!active) return;

    const timer = setInterval(() => {
      if (document.visibilityState !== "visible" || isUserEditing()) return;
      startTransition(() => router.refresh());
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [active, router]);

  if (!active) return null;

  return (
    <p className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground ring-1 ring-border">
      <span className="relative flex size-2" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/60 opacity-75" />
        <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
      </span>
      Updates automatically
    </p>
  );
}
