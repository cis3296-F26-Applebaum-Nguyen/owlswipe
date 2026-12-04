import { LogOut } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { signOut } from "@/app/(auth)/login/actions";
import { AppNavigation } from "@/components/app-navigation";
import { type ChatMenuItem, ChatsMenu } from "@/components/chats-menu";
import { BrandLogo } from "@/components/brand-logo";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getMyChats } from "@/lib/data/order-chat";
import { getWalletSnapshot } from "@/lib/data/wallet";
import { formatPickupSlot } from "@/lib/marketplace";
import { getRestaurant } from "@/lib/restaurants";
import { formatCents } from "@/lib/utils";

/** The signed-in user's chats for the header, or null if they couldn't be loaded. */
async function loadChats(userId: string): Promise<ChatMenuItem[] | null> {
  try {
    const now = new Date();
    return (await getMyChats(userId)).map((chat) => ({
      orderId: chat.orderId,
      role: chat.role,
      otherParty: chat.role === "sold" ? "buyer" : "seller",
      canSend: chat.canSend,
      restaurantName: getRestaurant(chat.restaurantSlug)?.name ?? chat.restaurantSlug,
      pickupLabel: formatPickupSlot(new Date(chat.pickupAt), now),
      lastMessage: chat.lastMessage,
    }));
  } catch (error) {
    // The rest of the page still works without the chat list.
    console.error(error);
    return null;
  }
}

export async function AppShell({ children }: Readonly<{ children: ReactNode }>) {
  const [user, wallet] = await Promise.all([getCurrentUser(), getWalletSnapshot()]);
  const chats = user ? await loadChats(user.id) : null;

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
                <ChatsMenu chats={chats} userId={user.id} />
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
