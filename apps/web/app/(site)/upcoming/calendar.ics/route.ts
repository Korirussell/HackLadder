import { getUpcomingEvents } from "@/lib/data";
import { toIcs } from "@/lib/ics";

// The upcoming schedule as an iCalendar feed people can subscribe to (§15 2026-12-16). Cached at
// the CDN for an hour, like the page, so calendar apps polling it don't each cost a render.
export async function GET() {
  const events = await getUpcomingEvents();
  return new Response(toIcs(events, new Date()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="hackladder-upcoming.ics"',
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
