import "server-only";

import { cache } from "react";

import { isAllowedEmail } from "@/lib/auth/email-domains";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string };

/**
 * The signed-in student, or null. Checked once per request. Sessions for emails outside
 * the allowed school domains are ignored, in case one was created before the signup hook.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub || !claims.email || !isAllowedEmail(claims.email)) return null;
  return { id: claims.sub, email: claims.email };
});

export async function getCurrentUserId() {
  return (await getCurrentUser())?.id ?? null;
}
