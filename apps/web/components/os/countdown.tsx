"use client";

import { useSyncExternalStore } from "react";

import { nextToStart } from "@/lib/cache-tags";
import type { NextEvent } from "@/lib/data";
import { timecode } from "@/lib/format";

// One shared clock that ticks each second while anything is subscribed.
const clock = {
  subscribe(onTick: () => void) {
    const t = setInterval(onTick, 1000);
    return () => clearInterval(t);
  },
  now: () => Math.floor(Date.now() / 1000),
  // Rendered empty on the server: the time left depends on when the page is viewed.
  server: () => null,
};

/**
 * The menu-bar countdown to the next big event, in DD:HH:MM:SS, ticking every second (§4.3).
 * It gets the next few events and picks the first still ahead, so the page around it can stay
 * cached for a week (§15 2026-11-18).
 */
export function Countdown({ events }: { events: NextEvent[] }) {
  const now = useSyncExternalStore(clock.subscribe, clock.now, clock.server);
  const next = now === null ? events[0] : nextToStart(events, now * 1000);
  if (!next) return null;
  const { name, starts_at: startsAt, website_url: href } = next;
  const left = now === null ? null : Date.parse(startsAt) - now * 1000;
  const label = left === null ? "--:--:--:--" : timecode(left);
  const body = (
    <>
      <span className="size-[7px] rounded-full bg-accent shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_25%,transparent)]" />
      <span className="max-w-[16ch] truncate max-[560px]:hidden">{name}</span>
      <b className="font-semibold">
        <time dateTime={startsAt}>{label}</time>
      </b>
    </>
  );
  const title = `Next MLH event: ${name}`;
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:underline" title={title}>
      {body}
    </a>
  ) : (
    <span className="flex items-center gap-2" title={title}>
      {body}
    </span>
  );
}
