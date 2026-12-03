import {
  CircleDollarSign,
  ClipboardList,
  House,
  PlusCircle,
  Store,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";

export type NavigationItem = {
  href: Route;
  label: string;
  icon: LucideIcon;
  matchPrefix?: string;
  /** Shown in the desktop header. Home is the logo and Balance is the wallet chip there. */
  inHeader?: boolean;
};

export const navigationItems: NavigationItem[] = [
  { href: "/", label: "Home", icon: House },
  {
    href: "/marketplace",
    label: "Marketplace",
    icon: Store,
    matchPrefix: "/marketplace/",
    inHeader: true,
  },
  {
    href: "/listings/new",
    label: "Sell a swipe",
    icon: PlusCircle,
    matchPrefix: "/listings/new/",
    inHeader: true,
  },
  { href: "/orders", label: "Orders", icon: ClipboardList, inHeader: true },
  { href: "/balance", label: "Balance", icon: CircleDollarSign },
];

export function isNavigationItemActive(
  pathname: string,
  item: NavigationItem,
) {
  return (
    pathname === item.href ||
    (item.matchPrefix !== undefined && pathname.startsWith(item.matchPrefix))
  );
}
