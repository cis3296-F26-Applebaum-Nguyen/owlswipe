import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Records a login attempt for this email and returns true, or returns false if the email
 * already hit the limit. Only the server can call this (it uses the secret key).
 */
export async function recordAuthAttempt(
  email: string,
  kind: "send_code" | "verify_code",
  limit: { attempts: number; window: string },
) {
  const { data, error } = await createAdminClient().rpc("record_auth_attempt", {
    attempt_email: email,
    attempt_kind: kind,
    max_attempts: limit.attempts,
    time_window: limit.window,
  });
  if (error) throw new Error(`Couldn't check the login limit: ${error.message}`);
  return data === true;
}
