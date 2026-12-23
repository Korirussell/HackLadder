import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const { data: mine } = auth?.claims ? await supabase.from("people").select("slug").maybeSingle() : { data: null };
  return NextResponse.json({ slug: mine?.slug ?? null }, { headers: { "Cache-Control": "private, no-store" } });
}
