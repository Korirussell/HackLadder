import { describe, expect, it, vi } from "vitest";

import { showsClaim } from "@/components/os/nav";
import { requestError } from "@/lib/add";
import { isUnknownAccount, projectSlug } from "@/lib/claim";
import { browserEvent, byDay, isBot, sameOrigin } from "@/lib/counts";
import { climb } from "@/lib/format";
import { visitorHash } from "@/lib/visitor";

vi.mock("server-only", () => ({}));

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const DAY = new Date("2026-12-23T10:00:00Z");

describe("daily counts", () => {
  it("leaves out bots and requests from other sites", () => {
    expect(isBot(CHROME)).toBe(false);
    for (const ua of [null, "", "Googlebot/2.1", "Mozilla/5.0 HeadlessChrome/140", "python-requests/2.32", "facebookexternalhit/1.1 preview"]) {
      expect(isBot(ua)).toBe(true);
    }
    expect(sameOrigin("https://www.hackladder.com", "www.hackladder.com")).toBe(true);
    expect(sameOrigin("https://evil.example", "www.hackladder.com")).toBe(false);
    expect(sameOrigin(null, "www.hackladder.com")).toBe(false);
  });

  it("takes only the events a browser may report", () => {
    expect(browserEvent("search")).toBe("search");
    expect(browserEvent("claim_verified")).toBeNull();
    expect(browserEvent("jane@example.com")).toBeNull();
  });

  it("fills in zeroes, newest day first", () => {
    const days = byDay([
      { day: "2026-12-21", event: "search", total: 4 },
      { day: "2026-12-22", event: "share", total: 1 },
    ]);
    expect(days.map((d) => [d.day, d.search, d.share])).toEqual([
      ["2026-12-22", 0, 1],
      ["2026-12-21", 4, 0],
    ]);
  });
});

describe("visitor limit", () => {
  it("never contains the address, and changes daily", () => {
    const today = visitorHash("203.0.113.7, 10.0.0.1", DAY, "secret");
    expect(today).toMatch(/^[0-9a-f]{32}$/);
    expect(visitorHash("203.0.113.7", DAY, "secret")).toBe(today);
    expect(visitorHash("203.0.113.8", DAY, "secret")).not.toBe(today);
    expect(visitorHash("203.0.113.7", new Date("2026-12-24T00:00:00Z"), "secret")).not.toBe(today);
  });

  it("treats one IPv6 network as one visitor", () => {
    const one = visitorHash("2001:db8:1:2::1", DAY, "secret");
    expect(visitorHash("2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd", DAY, "secret")).toBe(one);
    expect(visitorHash("2001:db8:1:3::1", DAY, "secret")).not.toBe(one);
  });

  it("is off without a secret or an address", () => {
    expect(visitorHash("203.0.113.7", DAY, "")).toBeNull();
    expect(visitorHash(null, DAY, "secret")).toBeNull();
  });

  it("explains each limit", () => {
    expect(requestError("add_requests_visitor_limit")).toContain("three usernames");
    expect(requestError("add_requests_busy")).toContain("tomorrow");
  });
});

describe("claiming", () => {
  it("shows the global claim button only where the page has no claim of its own", () => {
    expect(["/", "/hackers", "/e/x", "/how-ratings-work"].map(showsClaim)).toEqual([true, true, true, true]);
    expect(["/h/jane", "/claim", "/me", "/sign-in/confirm"].map(showsClaim)).toEqual([false, false, false, false]);
  });

  it("offers Add yourself only when the account isn't here", () => {
    expect(isUnknownAccount({ code: "P0001", message: 'No Devpost account called "x" is on HackLadder yet. Check the spelling.' })).toBe(true);
    expect(isUnknownAccount({ code: "P0001", message: "That profile is already yours." })).toBe(false);
  });
});

it("shows climbs and never a loss", () => {
  expect([climb(41), climb(0), climb(-12), climb(null)]).toEqual(["+41", "—", "—", "—"]);
});

it("reads a project from what people paste", () => {
  expect(projectSlug("https://devpost.com/software/face-time-os?ref=x")).toBe("face-time-os");
  expect(projectSlug("face-time-os")).toBe("face-time-os");
  expect(projectSlug("not a link")).toBeNull();
});
