// Calendar exports for /upcoming (§15 2026-12-16): an iCalendar feed and Google Calendar links.

export type CalendarEvent = {
  name: string;
  starts_at: string;
  ends_at: string;
  location: string | null;
  website_url: string | null;
};

/** 2027-01-08T14:00:00.000Z -> 20270108T140000Z */
export function icsTime(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** RFC 5545 text escaping: backslash, semicolon, comma and newlines. */
export function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 octets continue on the next line after a space (RFC 5545 §3.1). */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (new TextEncoder().encode(rest).length > 75) {
    let cut = 75;
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 75) cut--;
    out.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
  }
  out.push(rest);
  return out.join("\r\n");
}

/** A stable id per event, so calendar apps update an event instead of duplicating it. */
function uid(e: CalendarEvent): string {
  const key = `${e.name}|${e.starts_at}`;
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (Math.imul(31, h) + key.charCodeAt(i)) | 0;
  return `${(h >>> 0).toString(36)}-${icsTime(e.starts_at)}@hackladder.com`;
}

export function toIcs(events: CalendarEvent[], stamp: Date): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HackLadder//Upcoming hackathons//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:HackLadder upcoming hackathons",
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid(e)}`,
      `DTSTAMP:${icsTime(stamp.toISOString())}`,
      `DTSTART:${icsTime(e.starts_at)}`,
      `DTEND:${icsTime(e.ends_at)}`,
      `SUMMARY:${icsText(e.name)}`,
      ...(e.location ? [`LOCATION:${icsText(e.location)}`] : []),
      ...(e.website_url ? [`URL:${e.website_url}`] : []),
      `DESCRIPTION:${icsText(`MLH member hackathon. Schedule from mlh.com via hackladder.com/upcoming.${e.website_url ? `\n${e.website_url}` : ""}`)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

/** A Google Calendar "add event" link: no server work, nothing stored. */
export function googleCalendarUrl(e: CalendarEvent): string {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: e.name,
    dates: `${icsTime(e.starts_at)}/${icsTime(e.ends_at)}`,
    details: e.website_url ? `MLH member hackathon. ${e.website_url}` : "MLH member hackathon.",
  });
  if (e.location) p.set("location", e.location);
  return `https://calendar.google.com/calendar/render?${p}`;
}
