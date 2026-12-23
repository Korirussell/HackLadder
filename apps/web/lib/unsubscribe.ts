import "server-only";

import { publicClient } from "./supabase/public";

const TOKEN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function stopEmails(token: string | null): Promise<boolean> {
  if (!token || !TOKEN.test(token)) return false;
  const { data, error } = (await publicClient()?.rpc("stop_emails", { p_token: token })) ?? { data: false, error: null };
  if (error) throw new Error(`stop_emails: ${error.message}`);
  return Boolean(data);
}
