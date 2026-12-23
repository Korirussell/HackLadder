import { type NextRequest, NextResponse } from "next/server";

import { recordCount } from "@/lib/count-server";
import { browserEvent, isBot, sameOrigin } from "@/lib/counts";

export async function POST(request: NextRequest) {
  const event = browserEvent((await request.text()).slice(0, 40));
  const visitor = sameOrigin(request.headers.get("origin"), request.headers.get("host")) && !isBot(request.headers.get("user-agent"));
  if (event && visitor) await recordCount(event);
  return new NextResponse(null, { status: 204 });
}
