/** Login limits, enforced through public.record_auth_attempt(). */
export const CODE_REQUEST_LIMIT = { attempts: 5, window: "1 hour" } as const;
export const CODE_CHECK_LIMIT = { attempts: 10, window: "10 minutes" } as const;

export const loginMessages = {
  invalidEmail: "Enter your school email address.",
  invalidCode: "Enter the code from the email.",
  tooManyCodes: "You've asked for too many codes. Try again in an hour.",
  tooManyChecks: "Too many attempts. Wait 10 minutes, then try again or send a new code.",
  failed: "Something went wrong. Please try again.",
} as const;

export function notSchoolEmailMessage(domains: string[]) {
  return `Please use your school email address (${domains.map((domain) => `@${domain}`).join(" or ")}).`;
}

/** Turns a Supabase Auth error into something a student can act on. */
export function authErrorMessage(error: { code?: string; status?: number }, domains: string[]) {
  switch (error.code) {
    // Supabase uses the same code for a wrong code and an expired one.
    case "otp_expired":
      return "That code is wrong or has expired. Check your latest email, or send a new code.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many attempts right now. Wait a few minutes and try again.";
    case "email_address_invalid":
      return loginMessages.invalidEmail;
  }
  // The signup hook rejects other domains with a 403.
  if (error.status === 403) {
    // With the testing wildcard the app allowed the email, so it was Supabase's hook.
    return domains.includes("*")
      ? "Supabase rejected this email. To test with non-school emails, disable the Before User Created hook (Authentication → Hooks)."
      : notSchoolEmailMessage(domains);
  }
  return loginMessages.failed;
}
