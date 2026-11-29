"use client";

import { useActionState } from "react";

import { loginAction, type LoginState } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";

const inputClass =
  "h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring";

const initialState: LoginState = { step: "email" };

function Message({ error, notice }: { error?: string; notice?: string }) {
  if (error) {
    return (
      <p className="text-sm text-destructive" role="alert">
        {error}
      </p>
    );
  }
  return notice ? (
    <p className="text-sm text-muted-foreground" role="status">
      {notice}
    </p>
  ) : null;
}

export function LoginForm({ next, domain }: { next: string; domain: string }) {
  const [state, formAction, pending] = useActionState(loginAction, initialState);

  if (state.step === "email") {
    return (
      <form action={formAction} className="space-y-4">
        <input name="intent" type="hidden" value="send" />
        <label className="grid gap-1.5 text-sm font-medium">
          School email
          <input
            autoComplete="email"
            className={inputClass}
            defaultValue={state.email}
            name="email"
            placeholder={`you@${domain}`}
            required
            type="email"
          />
        </label>
        <Message error={state.error} />
        <Button className="h-11 w-full" disabled={pending} type="submit">
          {pending ? "Sending…" : "Send code"}
        </Button>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <form action={formAction} className="space-y-4">
        <input name="intent" type="hidden" value="verify" />
        <input name="email" type="hidden" value={state.email} />
        <input name="next" type="hidden" value={next} />
        <p className="text-sm text-muted-foreground">
          Enter the code we sent to <span className="font-medium text-foreground">{state.email}</span>. It expires in 10
          minutes.
        </p>
        <label className="grid gap-1.5 text-sm font-medium">
          Login code
          <input
            autoComplete="one-time-code"
            autoFocus
            className={`${inputClass} text-center text-xl tracking-[0.4em] tabular-nums`}
            inputMode="numeric"
            maxLength={12}
            name="code"
            pattern="[0-9 ]*"
            required
          />
        </label>
        <Message error={state.error} notice={state.notice} />
        <Button className="h-11 w-full" disabled={pending} type="submit">
          {pending ? "Checking…" : "Sign in"}
        </Button>
      </form>

      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <form action={formAction}>
          <input name="intent" type="hidden" value="send" />
          <input name="email" type="hidden" value={state.email} />
          <button className="text-primary hover:underline disabled:opacity-50" disabled={pending} type="submit">
            Send a new code
          </button>
        </form>
        <form action={formAction}>
          <input name="intent" type="hidden" value="change-email" />
          <button className="text-muted-foreground hover:underline disabled:opacity-50" disabled={pending} type="submit">
            Use a different email
          </button>
        </form>
      </div>
    </div>
  );
}
