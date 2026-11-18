import { describe, expect, it } from "vitest";

import { BROAD_TAGS, MAX_TAGS, nextToStart, tagsToRevalidate } from "@/lib/cache-tags";

describe("tagsToRevalidate", () => {
  it("refreshes everything when no tags are sent", () => {
    expect(tagsToRevalidate(null)).toEqual([...BROAD_TAGS]);
    expect(tagsToRevalidate({})).toEqual([...BROAD_TAGS]);
  });

  it("keeps known broad tags and single-page tags, once each", () => {
    expect(
      tagsToRevalidate({ tags: ["ratings", "hacker:jerryhe365", "event:treehacks-2024", "school:ua", "hacker:jerryhe365"] }),
    ).toEqual(["ratings", "hacker:jerryhe365", "event:treehacks-2024", "school:ua"]);
  });

  it("drops anything else", () => {
    expect(tagsToRevalidate({ tags: ["everything", "hacker:", "hacker:a b", "series:x", 7, "pages"] })).toEqual(["pages"]);
  });

  it("refuses a list too long to apply in one request", () => {
    expect(tagsToRevalidate({ tags: Array.from({ length: MAX_TAGS + 1 }, (_, i) => `hacker:h${i}`) })).toBeNull();
  });
});

describe("nextToStart", () => {
  const events = [
    { name: "A", starts_at: "2026-11-20T00:00:00Z" },
    { name: "B", starts_at: "2026-11-27T00:00:00Z" },
  ];

  it("picks the first event that hasn't started", () => {
    expect(nextToStart(events, Date.parse("2026-11-19T00:00:00Z"))?.name).toBe("A");
    expect(nextToStart(events, Date.parse("2026-11-21T00:00:00Z"))?.name).toBe("B");
  });

  it("is null once every event has started", () => {
    expect(nextToStart(events, Date.parse("2026-12-01T00:00:00Z"))).toBeNull();
  });
});
