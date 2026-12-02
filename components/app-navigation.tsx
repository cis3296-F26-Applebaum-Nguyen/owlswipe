"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  isNavigationItemActive,
  navigationItems,
} from "@/lib/navigation";
import { cn } from "@/lib/utils";

type AppNavigationProps = {
  variant: "desktop" | "mobile";
};

export function AppNavigation({ variant }: AppNavigationProps) {
  const pathname = usePathname();

  if (variant === "mobile") {
    return (
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border bg-background/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {navigationItems.map((item) => {
          const Icon = item.icon;
          const active = isNavigationItemActive(pathname, item);

          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-xs transition-colors outline-none focus-visible:bg-muted",
                active ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground",
              )}
              href={item.href}
              key={item.href}
            >
              <Icon aria-hidden="true" className="size-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
      {navigationItems
        .filter((item) => item.inHeader)
        .map((item) => {
          const active = isNavigationItemActive(pathname, item);

          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative rounded-md px-3 py-2 text-[0.95rem] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                "after:absolute after:inset-x-3 after:-bottom-[13px] after:h-[3px] after:rounded-full",
                active
                  ? "text-foreground after:bg-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
              href={item.href}
              key={item.href}
            >
              {item.label}
            </Link>
          );
        })}
    </nav>
  );
}
