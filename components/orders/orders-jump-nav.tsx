"use client";

const JUMP_TARGETS = [
    { href: "#requests-to-accept", label: "Requests to accept" },
    { href: "#your-purchases", label: "Your purchases" },
    { href: "#past-orders-heading", label: "Past orders" },
] as const;

export function OrdersJumpNav() {
    return (
        <nav aria-label="Jump to orders section" className="flex flex-wrap gap-2">
        {JUMP_TARGETS.map((item) => (
            <a
            className="rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-medium text-slate-100 ring-1 ring-white/15 transition hover:bg-white/15"
            href={item.href}
            key={item.href}
            >
            {item.label}
            </a>
        ))}
        </nav>
    );
}