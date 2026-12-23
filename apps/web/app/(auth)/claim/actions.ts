"use server";

import { updateTag } from "next/cache";

import { recordCount } from "@/lib/count-server";
import { type BioCode, claimResultMessage, friendlyError, isUnknownAccount, parseUsername } from "@/lib/claim";
import { createClient } from "@/lib/supabase/server";

export type ClaimState =
  | { step: "start"; error?: string; username?: string; unknown?: boolean }
  | { step: "code"; attemptId: number; code: BioCode; error?: string; checking?: boolean }
  | { step: "done"; message: string; slug: string | null };

async function startClaim(_prev: ClaimState, formData: FormData): Promise<ClaimState> {
  const raw = String(formData.get("username") ?? "");
  const username = parseUsername(raw);
  if (!username) return { step: "start", error: "Enter your Devpost username, as in devpost.com/your-username.", username: raw };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_claim", { p_username: username });
  const row = data?.[0];
  if (error || !row) return { step: "start", error: friendlyError(error), username, unknown: isUnknownAccount(error) };
  await recordCount("claim_started");
  return {
    step: "code",
    attemptId: row.attempt_id,
    code: { code: row.code, expiresAt: row.expires_at, username: row.username, displayName: row.display_name },
  };
}

async function verifyClaim(prev: ClaimState, formData: FormData): Promise<ClaimState> {
  if (prev.step !== "code") return prev;
  const attemptId = Number(formData.get("attempt"));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("verify_claim", { p_attempt_id: attemptId });
  if (error) return { ...prev, error: friendlyError(error) };
  const result = claimResultMessage(String(data));
  if (!result.ok) return { ...prev, error: result.message };

  return claimed(supabase, result.message);
}

async function claimed(supabase: Awaited<ReturnType<typeof createClient>>, message: string): Promise<ClaimState> {
  await recordCount("claim_verified");

  const { data: me } = await supabase.from("people").select("slug").maybeSingle();
  // Claimed badges, links and merged results show on profiles, event pages and boards: refresh
  // them all ("pages" too, since a merge moves results between profiles).
  updateTag("ratings");
  updateTag("pages");
  return { step: "done", message, slug: me?.slug ?? null };
}

async function claimWithGitHub(_prev: ClaimState, formData: FormData): Promise<ClaimState> {
  const raw = String(formData.get("username") ?? "");
  const username = parseUsername(raw);
  if (!username) return { step: "start", error: "Enter your Devpost username, as in devpost.com/your-username.", username: raw };
  await recordCount("claim_started");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("claim_with_github", { p_username: username });
  if (error) return { step: "start", error: friendlyError(error), username, unknown: isUnknownAccount(error) };
  const result = claimResultMessage(String(data));
  return result.ok ? claimed(supabase, data === "merged" ? "Verified. That account's results now count on your profile." : "It's yours.") : { step: "start", error: result.message, username };
}

/** Resume an open code from the list on /claim. */
async function resumeClaim(_prev: ClaimState, formData: FormData): Promise<ClaimState> {
  const attemptId = Number(formData.get("attempt"));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_claim_attempts");
  const row = data?.find((a) => a.attempt_id === attemptId);
  if (error || !row) return { step: "start", error: "That code expired. Get a new one." };
  return {
    step: "code",
    attemptId: row.attempt_id,
    code: { code: row.code, expiresAt: row.expires_at, username: row.username, displayName: row.display_name },
  };
}

/** One entry point for the claim form: the submit button's intent picks the step. */
export async function claimAction(prev: ClaimState, formData: FormData): Promise<ClaimState> {
  const intent = formData.get("intent");
  if (intent === "verify") return verifyClaim(prev, formData);
  if (intent === "github") return claimWithGitHub(prev, formData);
  if (intent === "resume") return resumeClaim(prev, formData);
  if (intent === "restart") return { step: "start" };
  return startClaim(prev, formData);
}
