"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { normalizeCode, normalizeTokenHash } from "@/lib/otp";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

export type SignInState = { status: "idle" | "sent" | "error"; message?: string; email?: string };
export type CodeState = { message?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function sendMagicLink(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const next = safeNext(String(formData.get("next") ?? ""), "/");
  if (!EMAIL.test(email)) return { status: "error", message: "That doesn't look like an email address.", email };

  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const supabase = await createClient();
  // The email template links to {{ .RedirectTo }}&token_hash=...: a page that signs in only when
  // the button is pressed, so mail scanners that open every link can't use it up (§15 2026-12-09).
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/sign-in/confirm?next=${encodeURIComponent(next)}` },
  });
  if (error) {
    return { status: "error", message: `The sign-in email wasn't sent: ${error.message}. Try again in a minute.`, email };
  }
  return { status: "sent", email };
}

/** The code typed from the email. Works in any browser, and scanners can't use it up. */
export async function verifyEmailCode(_prev: CodeState, formData: FormData): Promise<CodeState> {
  const email = String(formData.get("email") ?? "").trim();
  const next = safeNext(String(formData.get("next") ?? ""), "/");
  const token = normalizeCode(String(formData.get("code") ?? ""));
  if (!EMAIL.test(email)) return { message: "Send yourself a new sign-in email first." };
  if (!token) return { message: "Enter the code from the email: just the digits." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) return { message: "That code didn't work. It may have expired: send yourself a new one." };
  redirect(next);
}

/** The "Finish signing in" button on the page the email link opens. */
export async function confirmEmailLink(formData: FormData) {
  const next = safeNext(String(formData.get("next") ?? ""), "/");
  const tokenHash = normalizeTokenHash(String(formData.get("token_hash") ?? ""));
  if (tokenHash) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
    if (!error) redirect(next);
  }
  redirect(`/sign-in?error=link&next=${encodeURIComponent(next)}`);
}

export async function continueWithGitHub(formData: FormData) {
  const next = safeNext(String(formData.get("next") ?? ""), "/");
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const request = { provider: "github" as const, options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` } };
  const { data: identities } = auth?.claims ? await supabase.auth.getUserIdentities() : { data: null };
  const needsLinking = auth?.claims && !identities?.identities.some((i) => i.provider === "github");
  const { data, error } = needsLinking ? await supabase.auth.linkIdentity(request) : await supabase.auth.signInWithOAuth(request);
  if (error || !data.url) redirect(`/sign-in?error=github&next=${encodeURIComponent(next)}`);
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
