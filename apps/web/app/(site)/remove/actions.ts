"use server";

import { updateTag } from "next/cache";
import { headers } from "next/headers";

import { type BioCode, friendlyError, parseUsername, removalResultMessage } from "@/lib/claim";
import { publicClient } from "@/lib/supabase/public";
import { visitorHash } from "@/lib/visitor";

export type RemoveState =
  | { step: "start"; error?: string; username?: string }
  | { step: "hidden"; username: string; error?: string }
  | { step: "code"; code: BioCode; error?: string }
  | { step: "done"; message: string };

function refreshPages() {
  // They become "Hidden hacker" on boards and on every teammate's and event's page.
  updateTag("ratings");
  updateTag("pages");
}

async function hide(username: string): Promise<RemoveState> {
  const visitor = visitorHash((await headers()).get("x-forwarded-for"), new Date());
  const { error } = (await publicClient()?.rpc("request_removal", { p_username: username, ...(visitor && { p_visitor: visitor }) })) ?? {
    error: { message: "" },
  };
  if (error) return { step: "start", error: friendlyError(error), username };
  refreshPages();
  return { step: "hidden", username };
}

async function sendCode(username: string, onError: RemoveState): Promise<RemoveState> {
  const { data, error } = (await publicClient()?.rpc("start_removal", { p_username: username })) ?? { data: null, error: { message: "" } };
  const row = data?.[0];
  if (error || !row) return { ...onError, error: friendlyError(error) } as RemoveState;
  return { step: "code", code: { code: row.code, expiresAt: row.expires_at, username: row.username, displayName: row.display_name } };
}

async function verify(code: BioCode, prev: RemoveState): Promise<RemoveState> {
  const { data, error } = (await publicClient()?.rpc("verify_removal", { p_username: code.username, p_code: code.code })) ?? {
    data: null,
    error: { message: "" },
  };
  if (error) return { ...prev, error: friendlyError(error) } as RemoveState;
  const result = removalResultMessage(String(data));
  if (!result.ok) return { ...prev, error: result.message } as RemoveState;
  refreshPages();
  return { step: "done", message: result.message };
}

export async function removeAction(prev: RemoveState, formData: FormData): Promise<RemoveState> {
  const intent = formData.get("intent");
  if (intent === "restart") return { step: "start" };
  if (intent === "verify" && prev.step === "code") return verify(prev.code, prev);
  if (intent === "code" && prev.step === "hidden") return sendCode(prev.username, prev);

  const raw = String(formData.get("username") ?? "");
  const username = parseUsername(raw);
  if (!username) return { step: "start", error: "Enter your Devpost username, as in devpost.com/your-username.", username: raw };
  return intent === "code" ? sendCode(username, { step: "start", username }) : hide(username);
}
