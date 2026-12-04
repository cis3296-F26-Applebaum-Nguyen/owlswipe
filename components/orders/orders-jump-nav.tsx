"use client";

const JUMP_TARGETS = [
  { href: "#active-listings", label: "Your active listings" },
  { href: "#sold", label: "For sale by me" },
  { href: "#bought", label: "Purchased by me" },
  { href: "#past-orders-heading", label: "Past orders" },
] as const;

export function OrdersJumpNav() {
  return (
    <nav aria-label="Jump to orders section" className="flex flex-wrap gap-2">
      {JUMP_TARGETS.map((item) => (
        <a
          className="rounded-full bg-muted px-3.5 py-1.5 text-sm font-medium text-foreground ring-1 ring-border transition hover:bg-muted/80"
          href={item.href}
          key={item.href}
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
}
