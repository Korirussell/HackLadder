"use client";

import { useEffect, useState } from "react";

import { plural } from "@/lib/format";
import { BOOT_KEY } from "@/lib/theme";

/**
 * The one orchestrated moment (§4.5): a small window that runs for about a second on the first page
 * of a session. It sits in the corner and never covers the page (§15 2026-12-23). HEAD_SCRIPT adds
 * html.booting; without that class (seen this session, reduced motion) it never shows.
 * The counts are fetched here rather than rendered into every page (§15 2026-10-25).
 */
export function BootScreen() {
  const [pct, setPct] = useState(0);
  const [done, setDone] = useState(false);
  const [counts, setCounts] = useState<{ hackers: string; hackathons: string } | null>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (!html.classList.contains("booting")) return;
    try {
      sessionStorage.setItem(BOOT_KEY, "1");
    } catch {
      // Without storage it may show again next page; that's acceptable.
    }
    fetch("/api/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((s: { hackers: number; hackathons: number } | null) => {
        if (s) setCounts({ hackers: plural(s.hackers, "hacker"), hackathons: plural(s.hackathons, "hackathon") });
      })
      .catch(() => {});
    let p = 0;
    const timer = setInterval(() => {
      p = Math.min(100, p + 3 + Math.floor(Math.random() * 7));
      setPct(p);
      if (p === 100) {
        clearInterval(timer);
        setDone(true);
        setTimeout(() => html.classList.remove("booting"), 650);
      }
    }, 45);
    return () => clearInterval(timer);
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`boot sys pointer-events-none fixed right-5 bottom-5 z-[45] w-[min(300px,calc(100vw-32px))] rounded-win border border-line bg-win p-4 text-[12px] shadow-win max-[980px]:right-4 max-[980px]:bottom-4 ${done ? "done" : ""}`}
    >
      <div>
        <div className="mb-2.5 flex justify-between">
          <span>hackladder</span>
          <span>loading... {pct}%</span>
        </div>
        <div className="h-[3px] overflow-hidden rounded-sm bg-line">
          <i className="block h-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-2.5 flex justify-between text-muted">
          <span>{counts?.hackers ?? "\u00a0"}</span>
          <span>{counts?.hackathons}</span>
        </div>
      </div>
    </div>
  );
}
