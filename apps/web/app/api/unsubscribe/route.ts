import { type NextRequest, NextResponse } from "next/server";

import { stopEmails } from "@/lib/unsubscribe";

export async function POST(request: NextRequest) {
  const stopped = await stopEmails(request.nextUrl.searchParams.get("t"));
  return new NextResponse(null, { status: stopped ? 200 : 404 });
}
