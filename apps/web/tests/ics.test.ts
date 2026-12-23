import { describe, expect, it } from "vitest";

import { googleCalendarUrl, icsText, icsTime, toIcs } from "@/lib/ics";

const ev = {
  name: "SheHacks+ 11",
  starts_at: "2027-01-08T14:00:00.000Z",
  ends_at: "2027-01-10T22:30:00Z",
  location: "London, Ontario",
  website_url: "https://shehacks.ca",
};

describe("icsTime", () => {
  it("formats UTC basic time", () => {
    expect(icsTime(ev.starts_at)).toBe("20270108T140000Z");
    expect(icsTime(ev.ends_at)).toBe("20270110T223000Z");
  });
});

describe("icsText", () => {
  it("escapes commas, semicolons, backslashes and newlines", () => {
    expect(icsText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });
});

describe("toIcs", () => {
  const ics = toIcs([ev, { ...ev, name: "Hack Canada 2027", location: null, website_url: null }], new Date("2026-12-16T00:00:00Z"));

  it("wraps events in a calendar with CRLF line endings", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).not.toMatch(/[^\r]\n/);
  });

  it("writes times, escaped location and a stable uid", () => {
    expect(ics).toContain("DTSTART:20270108T140000Z\r\nDTEND:20270110T223000Z");
    expect(ics).toContain("LOCATION:London\\, Ontario");
    expect(toIcs([ev], new Date())).toContain(ics.match(/UID:[^\r]+/)![0]);
  });

  it("leaves out missing fields", () => {
    const second = ics.split("BEGIN:VEVENT")[2];
    expect(second).not.toContain("LOCATION:");
    expect(second).not.toContain("URL:");
  });

  it("folds lines at 75 octets", () => {
    const long = toIcs([{ ...ev, name: "x".repeat(200) }], new Date());
    for (const line of long.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(long).toContain(`SUMMARY:${"x".repeat(67)}\r\n ${"x".repeat(74)}`);
  });
});

describe("googleCalendarUrl", () => {
  it("builds a template link with dates and location", () => {
    const u = new URL(googleCalendarUrl(ev));
    expect(u.hostname).toBe("calendar.google.com");
    expect(u.searchParams.get("dates")).toBe("20270108T140000Z/20270110T223000Z");
    expect(u.searchParams.get("location")).toBe("London, Ontario");
    expect(u.searchParams.get("text")).toBe("SheHacks+ 11");
  });
});
