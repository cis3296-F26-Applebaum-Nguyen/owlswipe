import { z } from "zod";

// Server-side checks for which email addresses may sign in. The allowed domains come
// from ALLOWED_EMAIL_DOMAINS (comma-separated). Keep it in sync with the
// public.allowed_email_domains table, which Supabase Auth checks at signup.

/**
 * ALLOWED_EMAIL_DOMAINS=* lets any email sign in, for testing with throwaway addresses.
 * It's refused in production so it can't ship by accident.
 */
export const ANY_DOMAIN = "*";

/** "temple.edu, @Example.edu" → ["temple.edu", "example.edu"]. */
export function parseAllowedDomains(value: string | undefined) {
  const domains = (value ?? "")
    .split(",")
    .map((domain) => domain.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
  if (domains.length === 0) {
    throw new Error("ALLOWED_EMAIL_DOMAINS is not set. Add ALLOWED_EMAIL_DOMAINS=temple.edu to .env.local.");
  }
  return domains;
}

export function getAllowedEmailDomains(env: Record<string, string | undefined> = process.env) {
  const domains = parseAllowedDomains(env.ALLOWED_EMAIL_DOMAINS);
  if (domains.includes(ANY_DOMAIN) && env.NODE_ENV === "production") {
    throw new Error("ALLOWED_EMAIL_DOMAINS=* is for local testing only. Set real school domains in production.");
  }
  return domains;
}

const emailSchema = z.email();

/** " Max@Temple.EDU " → "max@temple.edu". Undefined if it isn't an email address. */
export function normalizeEmail(value: string) {
  const email = value.trim().toLowerCase();
  return emailSchema.safeParse(email).success ? email : undefined;
}

/** True only for an exact allowed domain: subdomains and look-alikes don't count. */
export function isAllowedEmail(email: string | null | undefined, domains = getAllowedEmailDomains()) {
  const normalized = email ? normalizeEmail(email) : undefined;
  if (!normalized) return false;
  if (domains.includes(ANY_DOMAIN)) return true;
  return domains.includes(normalized.slice(normalized.lastIndexOf("@") + 1));
}
