import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in user's id, or null when nobody is signed in. Checked once per request.
 *
 * TODO(auth): The login flow (#13/#17) still has to make sure only verified school emails
 * get a session. Until then this is just "has a Supabase session".
 */
export const getCurrentUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
});
