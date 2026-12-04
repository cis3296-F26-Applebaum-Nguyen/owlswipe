"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function OrdersRefreshButton() {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();

  return (
    <Button disabled={refreshing} onClick={() => startTransition(() => router.refresh())} variant="outline">
      <RefreshCw aria-hidden="true" className={cn(refreshing && "animate-spin")} />
      {refreshing ? "Refreshing…" : "Refresh orders"}
    </Button>
  );
}
