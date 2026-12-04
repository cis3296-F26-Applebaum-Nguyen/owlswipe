import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";

const footerLinks = [
  { href: "/marketplace", label: "Marketplace" },
  { href: "/listings/new", label: "Sell a swipe" },
  { href: "/orders", label: "Orders" },
  { href: "/faq", label: "FAQ" },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Link aria-label="OwlSwipe home" href="/">
            <BrandLogo size="sm" />
          </Link>
          <p>Campus meals, shared between students.</p>
        </div>
        <nav aria-label="Footer navigation">
          <ul className="flex flex-wrap gap-5">
            {footerLinks.map((item) => (
              <li key={item.href}>
                <Link className="transition-colors hover:text-foreground" href={item.href}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
