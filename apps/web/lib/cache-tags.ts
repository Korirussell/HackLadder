// Cache tags the pipeline and server actions may invalidate (§10, §15 2026-11-18).
//
// - "ratings": boards, lists, the home page and the sitemap. A few hundred URLs; every publish.
// - "pages": every profile, event and school page (about 200k, mostly fetched by crawlers).
//   Only a full refresh (the Monday run, or a nightly run that changed too much) sends it.
// - "hacker:<slug>", "event:<slug>", "school:<slug>": one page, for a targeted refresh.
// - "chrome": the menu bar in every page (the countdown's event list).
// - "events", "schools", "config": the upcoming list, school search, rank tiers.

export const BROAD_TAGS = ["ratings", "pages", "chrome", "events", "schools", "config"] as const;
const PAGE_TAG = /^(hacker|event|school):[A-Za-z0-9._-]{1,200}$/;
/** More than this and the caller should send a full refresh instead. */
export const MAX_TAGS = 2000;

/**
 * The tags to invalidate from a /api/revalidate body. No `tags` means a full refresh; unknown
 * tags are dropped; `null` means the list is too long (reject it rather than half-apply it).
 */
export function tagsToRevalidate(body: unknown): string[] | null {
  const tags = (body as { tags?: unknown } | null)?.tags;
  if (!Array.isArray(tags)) return [...BROAD_TAGS];
  if (tags.length > MAX_TAGS) return null;
  const known = new Set<string>(BROAD_TAGS);
  return [...new Set(tags.filter((t): t is string => typeof t === "string" && (known.has(t) || PAGE_TAG.test(t))))];
}

/** The countdown's event: the first that hasn't started at `now` (ms), from a list in start order. */
export function nextToStart<T extends { starts_at: string }>(events: readonly T[], now: number): T | null {
  return events.find((e) => Date.parse(e.starts_at) > now) ?? null;
}
