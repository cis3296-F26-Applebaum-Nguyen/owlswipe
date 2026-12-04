"use client";

import { ArrowDownLeft, ArrowRight, ArrowUpRight, Clock3, History, Plus, RefreshCw, Wallet } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { DepositForm } from "@/components/payments/deposit-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CAMPUS_TIME_ZONE } from "@/lib/marketplace";
import { cn, formatCents } from "@/lib/utils";
import { isWalletCredit, transactionLabels } from "@/lib/wallet";
import type { WalletSnapshot, WalletTransaction } from "@/src/server/modules/wallet";

type BalanceDashboardProps = {
  wallet: WalletSnapshot | null;
  transactions: WalletTransaction[];
};

const filters = [
  { value: "all", label: "All activity" },
  { value: "succeeded", label: "Completed" },
  { value: "pending", label: "Pending" },
  { value: "failed", label: "Failed" },
] as const;
type Filter = (typeof filters)[number]["value"];
const statusLabels = { succeeded: "Completed", pending: "Pending", failed: "Failed" };
const statusStyles = {
  succeeded: "bg-muted text-muted-foreground ring-border",
  pending: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-200 dark:ring-amber-400/30",
  failed: "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-200 dark:ring-rose-400/30",
};
const activityDate = new Intl.DateTimeFormat("en-US", {
  timeZone: CAMPUS_TIME_ZONE,
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
});
const PAGE_SIZE = 10;
const cardClassName = "border-border bg-card text-foreground shadow-none";

export function BalanceDashboard({ wallet, transactions }: BalanceDashboardProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [refreshing, startTransition] = useTransition();
  const router = useRouter();
  const filtered = transactions.filter((transaction) => filter === "all" || transaction.status === filter);

  function refresh() {
    startTransition(() => router.refresh());
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-4xl font-extrabold tracking-[-0.035em]">Your balance</h1>
          <p className="max-w-2xl text-muted-foreground">Keep track of your funds, swipe earnings, and wallet activity.</p>
        </div>
        <Button disabled={refreshing} onClick={refresh} variant="outline">
          <RefreshCw aria-hidden="true" className={cn(refreshing && "animate-spin")} />
          {refreshing ? "Refreshing…" : "Refresh balance"}
        </Button>
      </header>

      {!wallet ? (
        <div role="alert" className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <p className="font-semibold">Your balance couldn&apos;t be loaded.</p>
          <p className="text-sm text-muted-foreground">Refresh to try again. Your funds have not changed.</p>
        </div>
      ) : null}

      <section aria-label="Balance summary" className="grid gap-4 sm:grid-cols-2" aria-busy={refreshing}>
        <Card className={cardClassName}>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">Available balance</h2>
              <Wallet aria-hidden="true" className="size-5 text-primary" />
            </div>
            <p className="mt-2 text-4xl font-extrabold tracking-tight tabular-nums">
              {wallet ? formatCents(wallet.availableInCents) : "—"}
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">Your wallet funds after completed activity and any pending purchases or cash-outs.</p>
          </CardContent>
        </Card>
        <Card className={cardClassName}>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">Pending earnings</h2>
              <Clock3 aria-hidden="true" className="size-5 text-gold-ink" />
            </div>
            <p className="mt-2 text-4xl font-extrabold tracking-tight text-gold-ink tabular-nums">
              {wallet ? formatCents(wallet.pendingInCents) : "—"}
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">Earnings from sales awaiting completion. These aren&apos;t available to spend yet.</p>
          </CardContent>
        </Card>
      </section>

      <section aria-label="Manage funds" className="grid gap-4 sm:grid-cols-2">
        <Card className={cn(cardClassName, "scroll-mt-24")} id="add-funds">
          <CardHeader>
            <CardTitle className="text-lg">Add funds</CardTitle>
            <CardDescription>Top up your wallet to use toward your next meal swipe.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <DepositForm />
          </CardContent>
        </Card>
        <Card className={cardClassName}>
          <CardHeader>
            <CardTitle className="text-lg">Cash out</CardTitle>
            <CardDescription>Withdraw available earnings after your sales are complete.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button aria-describedby="cash-out-notice" disabled variant="outline"><ArrowUpRight aria-hidden="true" />Cash out</Button>
            <p className="text-xs text-muted-foreground" id="cash-out-notice">Coming soon. Withdrawals aren&apos;t available yet.</p>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="activity-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold" id="activity-heading">Transaction history</h2>
            <p className="text-sm text-muted-foreground">Your wallet activity, newest first. Times are shown in campus time.</p>
          </div>
          <label className="grid gap-1.5 text-xs font-medium">
            Filter activity
            <select
              className="h-10 rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onChange={(event) => { setFilter(event.target.value as Filter); setVisibleCount(PAGE_SIZE); }}
              value={filter}
            >
              {filters.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        </div>

        {!wallet ? (
          <p className="rounded-xl border border-dashed border-input p-8 text-center text-sm text-muted-foreground">Transaction history is temporarily unavailable.</p>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-input px-6 py-10 text-center" role="status">
            <History aria-hidden="true" className="size-6 text-muted-foreground" />
            <h3 className="font-semibold">{transactions.length === 0 ? "No transactions yet" : "No matching transactions"}</h3>
            <p className="max-w-md text-sm text-muted-foreground">
              {transactions.length === 0
                ? "Your deposits, purchases, earnings, refunds, and cash-outs will appear here."
                : "Try another filter to see the rest of your wallet activity."}
            </p>
            {transactions.length === 0 ? (
              <Button asChild variant="outline"><Link href="/listings/new"><Plus aria-hidden="true" />Sell a swipe</Link></Button>
            ) : null}
          </div>
        ) : (
          <>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label="Wallet transactions">
              {filtered.slice(0, visibleCount).map((transaction) => {
                const credit = isWalletCredit(transaction.type);
                const Icon = credit ? ArrowDownLeft : ArrowUpRight;
                return (
                  <li className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5" key={transaction.id}>
                    <span className={cn("hidden rounded-full p-2.5 sm:block", transaction.type === "sale" ? "bg-gold/10 text-gold-ink" : "bg-muted text-muted-foreground")}>
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-semibold">{transactionLabels[transaction.type]}{transaction.fundingSource === "card" ? " · Card" : ""}</p>
                      <time className="block text-xs text-muted-foreground" dateTime={transaction.createdAt}>{activityDate.format(new Date(transaction.createdAt))}</time>
                      {transaction.orderId ? <p className="break-all text-xs text-muted-foreground">Order {transaction.orderId.slice(0, 8)}</p> : null}
                      {transaction.type === "deposit" && transaction.status === "pending" && transaction.paymentId ? <Link className="inline-block text-xs font-semibold text-primary underline" href={`/payments/return?payment=${transaction.paymentId}` as Route}>Continue or cancel deposit</Link> : null}
                    </div>
                    <div className="shrink-0 space-y-2 text-right">
                      <p className={cn("font-semibold tabular-nums", transaction.status === "failed" ? "text-muted-foreground" : transaction.type === "sale" ? "text-gold-ink" : "text-foreground")}>
                        {transaction.fundingSource === "card" ? "" : credit ? "+" : "−"}{formatCents(transaction.amountInCents)}
                      </p>
                      <span className={cn("inline-block rounded-full px-2.5 py-1 text-xs font-medium ring-1", statusStyles[transaction.status])}>{statusLabels[transaction.status]}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground" role="status">Showing {Math.min(visibleCount, filtered.length)} of {filtered.length} transactions</p>
              {visibleCount < filtered.length ? <Button onClick={() => setVisibleCount((count) => count + PAGE_SIZE)} variant="outline">Show more</Button> : null}
            </div>
            <p className="text-xs text-muted-foreground">Pending deposits and refunds aren&apos;t available yet. Failed transactions and direct card payments don&apos;t change your wallet balance.</p>
          </>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6 text-sm">
        <p className="text-muted-foreground">Looking for your meal orders?</p>
        <Link className="inline-flex items-center gap-2 font-semibold text-primary hover:underline" href="/orders">View orders<ArrowRight aria-hidden="true" className="size-4" /></Link>
      </div>
    </div>
  );
}
