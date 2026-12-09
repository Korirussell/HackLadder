"use client";

import { useActionState } from "react";

import { type CodeState, sendMagicLink, type SignInState, verifyEmailCode } from "../actions";

const FIELD =
  "mt-2 flex flex-wrap items-center gap-3 rounded-search border border-line bg-bg py-2 pr-2 pl-4 focus-within:border-select focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--select)_25%,transparent)]";
const BUTTON = "rounded-button bg-ink px-4 py-[11px] text-[15px] font-bold text-bg disabled:opacity-60";

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(sendMagicLink, { status: "idle" });

  if (state.status === "sent" && state.email) return <CodeForm email={state.email} next={next} />;

  return (
    <form action={action} className="w-full">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="email" className="block text-[15px] font-semibold text-muted">
        Email
      </label>
      <div className={FIELD}>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={state.email}
          placeholder="you@school.edu"
          className="min-w-0 flex-1 bg-transparent text-[18px] placeholder:text-muted focus:outline-none"
        />
        <button type="submit" disabled={pending} className={BUTTON}>
          {pending ? "Sending" : "Send sign-in email"}
        </button>
      </div>
      {state.status === "error" && (
        <p className="mt-3 text-[15px]" role="alert">
          {state.message}
        </p>
      )}
    </form>
  );
}

function CodeForm({ email, next }: { email: string; next: string }) {
  const [state, action, pending] = useActionState<CodeState, FormData>(verifyEmailCode, {});
  return (
    <form action={action} className="w-full">
      <p className="max-w-[44ch] text-sub" role="status">
        We emailed {email} a code and a link. Type the code here, or open the link on any device. Both expire in an
        hour.
      </p>
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="next" value={next} />
      <label htmlFor="code" className="mt-5 block text-[15px] font-semibold text-muted">
        Code
      </label>
      <div className={FIELD}>
        <input
          id="code"
          name="code"
          required
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 \-]{6,13}"
          placeholder="123456"
          className="min-w-0 flex-1 bg-transparent font-mono text-[18px] tracking-[0.2em] placeholder:text-muted focus:outline-none"
        />
        <button type="submit" disabled={pending} className={BUTTON}>
          {pending ? "Signing in" : "Sign in"}
        </button>
      </div>
      {state.message && (
        <p className="mt-3 text-[15px]" role="alert">
          {state.message}
        </p>
      )}
    </form>
  );
}
