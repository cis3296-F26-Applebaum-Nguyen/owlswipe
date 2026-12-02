import { ArrowRight, Clock3, History, Plus, Store, Wallet } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCents } from "@/lib/utils";
import type { WalletSnapshot } from "@/src/server/modules/wallet";

type BalanceDashboardProps = {
  wallet: WalletSnapshot;
};

const cardClassName =
  "border-border bg-card text-foreground shadow-none";

export function BalanceDashboard({ wallet }: BalanceDashboardProps) {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-4xl font-extrabold tracking-[-0.035em]">
          Your wallet
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          See what is ready to spend and what is still pending from sales.
        </p>
      </header>

      <section
        aria-label="Balance summary"
        className="grid gap-4 sm:grid-cols-2"
      >
        <Card className={cardClassName}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardDescription className="text-muted-foreground">
                Available to spend
              </CardDescription>
              <Wallet aria-hidden="true" className="size-5 text-primary" />
            </div>
            <CardTitle className="text-4xl font-extrabold tracking-tight tabular-nums">
              {formatCents(wallet.availableInCents)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Ready to use on any active marketplace listing.
            </p>
          </CardContent>
        </Card>

        <Card className={cardClassName}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardDescription className="text-muted-foreground">
                Pending earnings
              </CardDescription>
              <Clock3 aria-hidden="true" className="size-5 text-gold-ink" />
            </div>
            <CardTitle className="text-4xl font-extrabold tracking-tight tabular-nums text-gold-ink">
              {formatCents(wallet.pendingInCents)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Released after the buyer confirms pickup.
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className={cardClassName} id="add-funds">
          <CardHeader>
            <CardTitle className="text-xl">Add funds</CardTitle>
            <CardDescription className="max-w-xl text-muted-foreground">
              Wallet top-ups are not connected yet. Browse current listings now
              and return here when payments launch.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button
              asChild
              
            >
              <Link href="/marketplace">
                <Store aria-hidden="true" />
                Browse marketplace
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              
              variant="outline"
            >
              <Link href="/listings/new">
                <Plus aria-hidden="true" />
                Sell a swipe
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className={cardClassName}>
          <CardHeader>
            <History aria-hidden="true" className="size-5 text-muted-foreground" />
            <CardTitle className="text-xl">Recent activity</CardTitle>
            <CardDescription className="text-muted-foreground">
              Transaction history will appear here when wallet payments are
              connected.
            </CardDescription>
          </CardHeader>
        </Card>
      </section>
    </div>
  );
}
