import type { Metadata } from "next";

import { Empty } from "@/components/site/bits";
import { SectionHead, Win } from "@/components/os/window";
import { getUpcomingEvents } from "@/lib/data";
import { plural } from "@/lib/format";
import { UpcomingList } from "@/components/site/upcoming-list";

export const metadata: Metadata = {
  title: "Upcoming events",
  description: "Upcoming MLH member hackathons, the events that count toward HackLadder ratings.",
  alternates: { canonical: "/upcoming" },
};

// Phase 5 adds field-strength forecasts and personal odds; for now, the schedule (§10).
export default async function Upcoming() {
  const events = await getUpcomingEvents();
  return (
    <>
      <SectionHead as="h1" title="Coming up">
        Upcoming MLH member events. In-person ones count toward ratings. Odds for each arrive in a later update.
      </SectionHead>
      <Win
        title="~/upcoming"
        meta="soonest first"
        status={[plural(events.length, "event"), "schedule from mlh.com"]}
      >
        {events.length ? (
          <UpcomingList events={events} />
        ) : (
          <Empty>No upcoming events on the schedule right now. The MLH schedule is checked every Monday.</Empty>
        )}
      </Win>
      <p className="sys mt-3 text-muted">
        Subscribe in any calendar app:{" "}
        <a href="/upcoming/calendar.ics" rel="nofollow" className="underline hover:text-ink">
          hackladder.com/upcoming/calendar.ics
        </a>
      </p>
    </>
  );
}
