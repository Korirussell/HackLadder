import "server-only";

import type { Counted } from "./counts";
import { publicClient } from "./supabase/public";

export async function recordCount(event: Counted): Promise<void> {
  const { error } = (await publicClient()?.rpc("count_event", { p_event: event })) ?? { error: null };
  if (error) console.error(`count ${event}: ${error.message}`);
}
