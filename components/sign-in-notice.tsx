import { LogIn } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** Shown where signed-out visitors would otherwise see an empty page. */
export function SignInNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-500/10 p-4 text-sm text-blue-100 ring-1 ring-blue-400/30">
      <p>{children}</p>
      <Link
        className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-500"
        href="/login"
      >
        <LogIn aria-hidden="true" className="size-4" />
        Sign in
      </Link>
    </div>
  );
}
