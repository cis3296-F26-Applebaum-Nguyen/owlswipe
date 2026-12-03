import { LogOut } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { signOut } from "@/app/(auth)/login/actions";
import { AppNavigation } from "@/components/app-navigation";
import { BrandLogo } from "@/components/brand-logo";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getWalletSnapshot } from "@/lib/data/wallet";
import { formatCents } from "@/lib/utils";

export async function AppShell({ children }: Readonly<{ children: ReactNode }>) {
  const [user, wallet] = await Promise.all([getCurrentUser(), getWalletSnapshot()]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6 lg:px-8">
          <Link
            aria-label="OwlSwipe home"
            className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
            href="/"
          >
            <BrandLogo priority />
          </Link>

          <AppNavigation variant="desktop" />

          <div className="ml-auto flex min-w-0 items-center gap-2">
            {user ? (
              <>
                <Link
                  aria-label={wallet ? `Wallet: ${formatCents(wallet.availableInCents)} available` : "Wallet: balance unavailable"}
                  className="rounded-md px-3 py-1.5 text-sm font-semibold tabular-nums ring-1 ring-border transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  href="/balance"
                >
                  {wallet ? formatCents(wallet.availableInCents) : "Wallet"}
                </Link>
                <span className="hidden max-w-48 truncate text-sm text-muted-foreground lg:inline" title={user.email}>
                  {user.email}
                </span>
                <form action={signOut}>
                  <Button className="text-muted-foreground" size="sm" type="submit" variant="ghost">
                    <LogOut aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">Log out</span>
                  </Button>
                </form>
              </>
            ) : (
              <Button asChild size="sm">
                <Link href="/login">Sign in</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-10 pb-28 sm:px-6 md:pb-16 lg:px-8 lg:pt-14">
        {children}
      </main>
      <div className="pb-16 md:pb-0">
        <SiteFooter />
      </div>

      <AppNavigation variant="mobile" />
    </div>
  );
}
