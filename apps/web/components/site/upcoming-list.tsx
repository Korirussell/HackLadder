"use client";

import { useMemo, useState } from "react";

import type { UpcomingEvent } from "@/lib/data";
import { dateRange } from "@/lib/format";
import { googleCalendarUrl } from "@/lib/ics";

const FORMAT: Record<string, string> = { physical: "in person", digital: "online", hybrid_physical: "hybrid" };
const chip =
  "rounded-md border border-line bg-win px-2.5 py-1 hover:border-ink aria-pressed:border-select aria-pressed:bg-select aria-pressed:text-select-ink";

function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** The schedule with format and country filters, run in the browser so the page stays one cached render. */
export function UpcomingList({ events }: { events: UpcomingEvent[] }) {
  const [format, setFormat] = useState<"all" | "physical" | "online">("all");
  const [country, setCountry] = useState<string>("all");
  const countries = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of events) if (e.country) n.set(e.country, (n.get(e.country) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [events]);
  const shown = events.filter(
    (e) =>
      (format === "all" || (format === "online" ? e.format === "digital" : e.format !== "digital")) &&
      (country === "all" || e.country === country),
  );

  return (
    <>
      <div className="sys flex flex-wrap items-center gap-2 border-b border-line px-3.5 py-3">
        {(["all", "physical", "online"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)} className={chip}>
            {f === "all" ? "any format" : f === "physical" ? "in person" : "online"}
          </button>
        ))}
        {countries.length > 1 && (
          <label className="ml-auto flex items-center gap-2">
            <span className="text-muted">country</span>
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="rounded-md border border-line bg-win px-2 py-1 text-ink"
            >
              <option value="all">all</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {countryName(c)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {shown.length ? (
        <ol>
          {shown.map((e) => (
            <li
              key={`${e.name}-${e.starts_at}`}
              className="grid grid-cols-[180px_1fr_auto] items-center gap-4 border-b border-line px-3.5 py-3 last:border-b-0 max-[980px]:grid-cols-1 max-[980px]:gap-1"
            >
              <span className="sys text-muted">{dateRange(e.starts_at, e.ends_at)}</span>
              <span>
                {e.website_url ? (
                  <a href={e.website_url} target="_blank" rel="noreferrer" className="text-[17px] font-bold tracking-[-0.03em] hover:underline">
                    {e.name} ↗
                  </a>
                ) : (
                  <b className="text-[17px] tracking-[-0.03em]">{e.name}</b>
                )}
                {e.location && <span className="block text-[13px] text-muted">{e.location}</span>}
              </span>
              <span className="sys flex items-center gap-3 text-muted">
                {FORMAT[e.format] ?? e.format}
                <a href={googleCalendarUrl(e)} target="_blank" rel="noreferrer nofollow" className="underline hover:text-ink">
                  add to calendar
                </a>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="px-3.5 py-6 text-muted">No upcoming events match. Try another country or format.</p>
      )}
    </>
  );
}
