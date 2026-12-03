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
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <Link aria-label="OwlSwipe home" href="/">
            <BrandLogo priority size="lg" />
          </Link>
          <CardTitle className="text-2xl">Sign in with your school email</CardTitle>
          <CardDescription>
            We&apos;ll email you a one-time code. No password needed, and your first sign-in creates your account.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <LoginForm domain={exampleDomain} next={safeNextPath(Array.isArray(next) ? next[0] : next)} />
          <Link className="block text-center text-sm text-muted-foreground hover:underline" href="/marketplace">
            Browse the marketplace without signing in
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
