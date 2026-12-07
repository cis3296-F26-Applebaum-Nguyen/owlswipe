"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { FAQ_CATEGORIES } from "@/lib/faq-data";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";

    export default function FaqPage() {
    const [query, setQuery] = useState("");
    const normalizedQuery = query.trim().toLowerCase();

    const filteredCategories = FAQ_CATEGORIES.map((category) => ({
        ...category,
        items: category.items.filter(
        (item) =>
            item.question.toLowerCase().includes(normalizedQuery) ||
            item.answer.toLowerCase().includes(normalizedQuery)
        ),
    })).filter((category) => category.items.length > 0);

    return (
        <main className="mx-auto max-w-3xl px-4 py-10 space-y-8">
        <header className="space-y-2">
            <p className="text-sm font-medium text-primary">OwlSwipe Help</p>
            <h1 className="text-3xl font-bold tracking-tight">
            Frequently Asked Questions
            </h1>
            <p className="text-muted-foreground">
            Quick answers about school email verification, buying and selling
            meal swipes, and wallet payouts.
            </p>
        </header>

        <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
            type="search"
            placeholder="Search questions (e.g., confirmation email, junk folder, pending)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
            />
        </div>

        {filteredCategories.length === 0 ? (
            <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
            No matching questions found for &ldquo;{query}&rdquo;. Try searching
            for <span className="font-medium text-foreground">email</span>,{" "}
            <span className="font-medium text-foreground">GrubHub</span>, or{" "}
            <span className="font-medium text-foreground">pending</span>.
            </div>
        ) : (
            <div className="space-y-8">
            {filteredCategories.map((category) => (
                <section key={category.title} className="space-y-3">
                <h2 className="text-lg font-semibold">{category.title}</h2>
                <Accordion
                    type="multiple"
                    defaultValue={["missing-confirmation-email"]}
                    className="rounded-lg border px-4"
                >
                    {category.items.map((item) => (
                    <AccordionItem key={item.id} value={item.id}>
                        <AccordionTrigger className="text-left">
                        {item.question}
                        </AccordionTrigger>
                        <AccordionContent className="text-muted-foreground leading-relaxed">
                        {item.answer}
                        </AccordionContent>
                    </AccordionItem>
                    ))}
                </Accordion>
                </section>
            ))}
            </div>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-muted/30 p-4 text-sm">
            <span className="text-muted-foreground">
            Ready to sign in or browse available swipes?
            </span>
            <div className="flex gap-4 font-medium">
            <Link href="/login" className="text-primary hover:underline">
                Sign in
            </Link>
            <Link href="/marketplace" className="text-primary hover:underline">
                Marketplace
            </Link>
            </div>
        </footer>
        </main>
    );
}