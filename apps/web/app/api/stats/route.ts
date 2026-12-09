import { NextResponse } from "next/server";

import { getSiteStats } from "@/lib/data";

// The boot screen's counts, fetched in the browser. In the chrome's HTML they changed every page
// on every publish, and Vercel bills a write for each regenerated page that differs (§15 2026-10-25).
export async function GET() {
  const { hackers, hackathons } = await getSiteStats();
  // Every first visit fetches this; let the CDN answer instead of a function (§15 2026-12-09).
  return NextResponse.json(
    { hackers, hackathons },
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
