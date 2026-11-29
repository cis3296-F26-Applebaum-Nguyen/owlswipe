"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";

import { getAllowedEmailDomains, isAllowedEmail, normalizeEmail } from "@/lib/auth/email-domains";
import {
  authErrorMessage,
  CODE_CHECK_LIMIT,
  CODE_REQUEST_LIMIT,
  loginMessages,
  notSchoolEmailMessage,
} from "@/lib/auth/login-errors";
import { safeNextPath } from "@/lib/auth/routes";
import { recordAuthAttempt } from "@/lib/data/auth-attempts";
import { createClient } from "@/lib/supabase/server";

export type LoginState =
  | { step: "email"; email?: string; error?: string }
  | { step: "code"; email: string; error?: string; notice?: string };

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

/** One action for the whole login form; the submit button's `intent` says which step. */
export async function loginAction(previous: LoginState, formData: FormData): Promise<LoginState> {
  const intent = text(formData, "intent");
  if (intent === "change-email") return { step: "email", email: previous.step === "code" ? previous.email : undefined };
  if (intent === "verify") return verifyCode(formData);
  return sendCode(formData, previous.step);
}

async function sendCode(formData: FormData, fromStep: LoginState["step"]): Promise<LoginState> {
  const typed = text(formData, "email");
  const email = normalizeEmail(typed);
  const domains = getAllowedEmailDomains();
  const failure = (error: string): LoginState =>
    fromStep === "code" && email ? { step: "code", email, error } : { step: "email", email: typed, error };

  if (!email) return failure(loginMessages.invalidEmail);
  // Checked here, before Supabase is asked to send anything.
  if (!isAllowedEmail(email, domains)) return failure(notSchoolEmailMessage(domains));

  try {
    if (!(await recordAuthAttempt(email, "send_code", CODE_REQUEST_LIMIT))) {
      return failure(loginMessages.tooManyCodes);
    }

    const supabase = await createClient();
    // New emails get an account on their first successful login.
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) return failure(authErrorMessage(error, domains));
  } catch (error) {
    console.error(error);
    return failure(loginMessages.failed);
  }

  return { step: "code", email, notice: `We sent a code to ${email}.` };
}

async function verifyCode(formData: FormData): Promise<LoginState> {
  const email = normalizeEmail(text(formData, "email"));
  const domains = getAllowedEmailDomains();
  if (!email || !isAllowedEmail(email, domains)) return { step: "email", error: loginMessages.invalidEmail };

  const code = text(formData, "code").replace(/\s/g, "");
  if (!/^\d{6,10}$/.test(code)) return { step: "code", email, error: loginMessages.invalidCode };

  try {
    if (!(await recordAuthAttempt(email, "verify_code", CODE_CHECK_LIMIT))) {
      return { step: "code", email, error: loginMessages.tooManyChecks };
    }

    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
    if (error) return { step: "code", email, error: authErrorMessage(error, domains) };
  } catch (error) {
    console.error(error);
    return { step: "code", email, error: loginMessages.failed };
  }

  // The session cookie is set now; go back to where the student started.
  redirect(safeNextPath(text(formData, "next")) as Route);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
