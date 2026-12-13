import type { Metadata } from "next";
import Link from "next/link";

import { LoginForm } from "@/components/auth/login-form";
import { BrandLogo } from "@/components/brand-logo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ANY_DOMAIN, getAllowedEmailDomains } from "@/lib/auth/email-domains";
import { safeNextPath } from "@/lib/auth/routes";

export const metadata: Metadata = {
  title: "Sign in",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams;
  const [domain] = getAllowedEmailDomains();
  // With the testing wildcard, show a generic example instead of "you@*".
  const exampleDomain = domain === ANY_DOMAIN ? "example.com" : domain!;

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-muted/40 px-4 py-12">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-48 bg-linear-to-b from-primary/8 to-transparent"
      />

      <div className="relative w-full max-w-md">
        <Link
          aria-label="OwlSwipe home"
          className="mx-auto mb-8 flex w-fit rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          href="/"
        >
          <BrandLogo priority size="lg" />
        </Link>

        <Card className="border-border/80 bg-card/95 shadow-xl shadow-foreground/5">
          <CardHeader className="space-y-2 text-center">
            <CardTitle className="text-3xl tracking-tight">Welcome back</CardTitle>
            <CardDescription className="text-base">
              Sign in with your school email to buy and sell meal swipes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <LoginForm domain={exampleDomain} next={safeNextPath(Array.isArray(next) ? next[0] : next)} />
            <div className="space-y-3 border-t border-border pt-5 text-center text-sm text-muted-foreground">
              <p>No password needed. We&apos;ll send you a one-time code.</p>
              <Link className="font-medium text-foreground hover:text-primary hover:underline" href="/marketplace">
                Browse the marketplace without signing in
              </Link>
            </div>
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Your first successful sign-in creates your OwlSwipe account.
        </p>
      </div>
    </main>
  );
}
