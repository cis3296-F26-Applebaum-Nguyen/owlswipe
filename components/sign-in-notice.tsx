import { LogIn } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

/** Shown where signed-out visitors would otherwise see an empty page. */
export function SignInNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-sm">
      <p>{children}</p>
      <Button asChild size="sm">
        <Link href="/login">
          <LogIn aria-hidden="true" />
          Sign in
        </Link>
      </Button>
    </div>
  );
}
