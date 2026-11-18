import { revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

import { MAX_TAGS, tagsToRevalidate } from "@/lib/cache-tags";

// The pipeline calls this after publishing ratings (§10: on-demand revalidation), with
// Authorization: Bearer $REVALIDATE_SECRET. Without the secret configured it's switched off,
// and pages fall back to their weekly cache lifetime. A body of {"tags": [...]} refreshes just
// those (lib/cache-tags.ts); no body refreshes everything.
export async function POST(request: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return NextResponse.json({ error: "Revalidation isn't configured." }, { status: 404 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Wrong or missing token." }, { status: 401 });
  }
  const tags = tagsToRevalidate(await request.json().catch(() => null));
  if (!tags) return NextResponse.json({ error: `At most ${MAX_TAGS} tags; send no body for a full refresh.` }, { status: 413 });
  for (const tag of tags) revalidateTag(tag, "max");
  return NextResponse.json({ revalidated: tags.length });
}
