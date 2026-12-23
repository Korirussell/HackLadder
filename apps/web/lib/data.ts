import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { asPage, type EventPage, type EventRecap, type HackerPage, type HeadToHead, type SchoolPage, type SeriesPage } from "./pages";
import { activeYears } from "./ladder-view";
import type { SearchHit } from "./search";
import { seasonOf } from "./season";
import { publicClient } from "./supabase/public";

// Every public read, cached and shared by all visitors, and invalidated by tag through
// /api/revalidate (lib/cache-tags.ts). Boards and lists carry "ratings", which every publish
// refreshes. Profile, event and school pages (about 200k, nearly all fetched only by crawlers)
// carry "pages" plus their own tag: a nightly publish refreshes just the pages whose numbers
// changed, and the Monday run refreshes them all (§15 2026-11-18).

export const PER_PAGE = 50;

async function rpc<T>(name: string, args: Record<string, unknown>, empty: T): Promise<T> {
  const supabase = publicClient();
  if (!supabase) return empty;
  // The page functions all share one calling convention; their results are typed by the callers.
  const { data, error } = await (supabase.rpc as (n: string, a: Record<string, unknown>) => PromiseLike<{
    data: unknown;
    error: { message: string } | null;
  }>)(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return (data ?? empty) as T;
}

export type SiteStats = {
  hackers: number;
  rated_hackers: number;
  hackathons: number;
  rated_events: number;
  updated_at: string | null;
};

export async function getSiteStats(): Promise<SiteStats> {
  "use cache";
  cacheLife("published");
  cacheTag("ratings");
  const rows = await rpc<SiteStats[]>("site_stats", {}, []);
  return rows[0] ?? { hackers: 0, rated_hackers: 0, hackathons: 0, rated_events: 0, updated_at: null };
}

/** The current Aug-Jul season, for the sticker and season labels. */
export async function getCurrentSeason(): Promise<{ start: number; name: string }> {
  "use cache";
  cacheLife("days");
  return seasonOf(new Date());
}

export async function getActiveYears(): Promise<number[]> {
  "use cache";
  cacheLife("days");
  return activeYears(new Date());
}

export type NextEvent ={ name: string; starts_at: string; ends_at: string; location: string | null; website_url: string | null };

/**
 * The next few events for the menu-bar countdown, which picks the first one still ahead in the
 * browser. It's in the chrome of every page, and a nested lifetime caps the page's own: fetching
 * a list lets it keep the weekly lifetime instead of making every page regenerate daily
 * (§15 2026-11-18). Only a full refresh ("chrome") updates it.
 */
export async function getNextEvents(): Promise<NextEvent[]> {
  "use cache";
  cacheLife("published");
  cacheTag("chrome");
  return rpc<NextEvent[]>("upcoming_events", { p_limit: 25 }, []);
}

export type UpcomingEvent = NextEvent & { format: string; country: string | null };

export async function getUpcomingEvents(): Promise<UpcomingEvent[]> {
  "use cache";
  cacheLife("hours"); // one page, and "upcoming" depends on the date
  cacheTag("events");
  return rpc<UpcomingEvent[]>("upcoming_events", { p_limit: 120 }, []);
}

export type LadderRow = {
  rank: number;
  total: number;
  slug: string;
  display_name: string;
  school_name: string | null;
  school_slug: string | null;
  score: number;
  events: number;
  placements: number;
  month_change: number;
  tier: string | null;
  is_claimed: boolean;
  best_event_slug: string | null;
  best_event_title: string | null;
  best_prize: string | null;
  provisional?: boolean;
};

export type LadderFilters = { school?: string; established?: boolean; activeYear?: number };

export async function getLadder(page = 1, filters: LadderFilters = {}, perPage = PER_PAGE): Promise<LadderRow[]> {
  "use cache";
  cacheLife("published");
  cacheTag("ratings");
  return rpc<LadderRow[]>(
    "ladder",
    {
      p_limit: perPage,
      p_offset: (page - 1) * perPage,
      ...(filters.school ? { p_school: filters.school } : {}),
      ...(filters.established ? { p_established: true } : {}),
      ...(filters.activeYear ? { p_active_year: filters.activeYear } : {}),
    },
    [],
  );
}

export async function getProvisionalCount(): Promise<number> {
  "use cache";
  cacheLife("published");
  cacheTag("ratings");
  return Number(await rpc<number>("provisional_count", {}, 0));
}

export async function getHacker(slug: string): Promise<HackerPage | null> {
  "use cache";
  cacheLife("published");
  cacheTag("pages", `hacker:${slug}`);
  return asPage<HackerPage>(await rpc<unknown>("hacker_page", { p_slug: slug }, null));
}

export type EventBoardRow = {
  rank: number;
  total: number;
  slug: string;
  title: string;
  location: string | null;
  is_online: boolean;
  ends_on: string | null;
  teams: number;
  elite: number;
  win_odds: number | null;
  event_rating: number | null;
  event_tier: string | null;
  series_slug: string | null;
};

export type EventFilters = { year?: number; online?: boolean; minTeams?: number };

export async function getEventBoard(page = 1, filters: EventFilters = {}, perPage = PER_PAGE): Promise<EventBoardRow[]> {
  "use cache";
  cacheLife("published");
  cacheTag("ratings");
  return rpc<EventBoardRow[]>(
    "event_board",
    {
      p_limit: perPage,
      p_offset: (page - 1) * perPage,
      ...(filters.year ? { p_year: filters.year } : {}),
      ...(filters.online !== undefined ? { p_online: filters.online } : {}),
      ...(filters.minTeams ? { p_min_teams: filters.minTeams } : {}),
    },
    [],
  );
}

export type SeriesBoardRow = {
  rank: number;
  slug: string;
  name: string;
  editions: number;
  rating: number | null;
  best_slug: string | null;
  best_title: string | null;
};

export async function getSeriesBoard(limit = 50): Promise<SeriesBoardRow[]> {
  "use cache";
  cacheLife("published");
  cacheTag("ratings");
  return rpc<SeriesBoardRow[]>("series_board", { p_limit: limit }, []);
}

export async function getEvent(slug: string): Promise<EventPage | null> {
  "use cache";
  cacheLife("published");
  cacheTag("pages", `event:${slug}`);
  return asPage<EventPage>(await rpc<unknown>("event_page", { p_slug: slug }, null));
}

export async function getRecap(slug: string): Promise<EventRecap | null> {
  "use cache";
  cacheLife("published");
  cacheTag("pages", `event:${slug}`);
  return asPage<EventRecap>(await rpc<unknown>("event_recap", { p_slug: slug }, null));
}

export async function findHacker(name: string): Promise<string | null> {
  return rpc<string | null>("find_hacker", { p_name: name }, null);
}

export async function getLadderPosition(name: string): Promise<number | null> {
  const rank = await rpc<number | null>("ladder_position", { p_name: name }, null);
  return rank === null ? null : Number(rank);
}

export async function getHeadToHead(a: string, b: string): Promise<HeadToHead | null> {
  return asPage<HeadToHead>(await rpc<unknown>("head_to_head", { p_a: a, p_b: b }, null));
}

export async function getSeries(slug: string): Promise<SeriesPage | null> {
  "use cache";
  cacheLife("published");
  cacheTag("ratings");
  return asPage<SeriesPage>(await rpc<unknown>("series_page", { p_slug: slug }, null));
}

export type SchoolRow = { rank: number; slug: string; name: string; rating: number; members: number; season: string };

export async function getSchoolBoard(season: string | null = null): Promise<SchoolRow[]> {
  "use cache";
  cacheLife("published");
  cacheTag("ratings");
  return rpc<SchoolRow[]>("school_board", season ? { p_season: season } : {}, []);
}

const SCHOOLS_WORTH_SHOWING = 5;

export async function hasSchoolBoard(): Promise<boolean> {
  "use cache";
  cacheLife("published");
  cacheTag("chrome");
  return (await rpc<SchoolRow[]>("school_board", {}, [])).length >= SCHOOLS_WORTH_SHOWING;
}

export async function getSchoolSeasons(): Promise<string[]> {
  "use cache";
  cacheLife("published");
  cacheTag("ratings");
  return rpc<string[]>("school_seasons", {}, []);
}

export async function getSchool(slug: string): Promise<SchoolPage | null> {
  "use cache";
  cacheLife("published");
  cacheTag("pages", `school:${slug}`);
  return asPage<SchoolPage>(await rpc<unknown>("school_page", { p_slug: slug }, null));
}

export type CrewRow = {
  rank: number;
  members: { slug: string; name: string }[];
  size: number;
  events: number;
  placements: number;
  overperformance: number | null;
  score: number | null;
};

export async function getCrews(page = 1, perPage = PER_PAGE): Promise<CrewRow[]> {
  "use cache";
  cacheLife("published");
  cacheTag("ratings");
  return rpc<CrewRow[]>("crew_board", { p_limit: perPage, p_offset: (page - 1) * perPage }, []);
}

export type RankTier = { name: string; top_percent: number | null; top_n: number | null; position: number };

export async function getRankTiers(): Promise<RankTier[]> {
  "use cache";
  cacheLife("days");
  cacheTag("config");
  const supabase = publicClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("public_rank_tiers").select("*").order("position");
  if (error) throw new Error(`rank tiers: ${error.message}`);
  return (data ?? []).map((t) => ({
    name: t.name ?? "",
    top_percent: t.top_percent,
    top_n: t.top_n,
    position: t.position ?? 0,
  }));
}

// Not cached: every distinct query (each debounced keystroke) would be its own cache write, and
// the search RPC is a fast index lookup (§15 2026-10-23).
export async function searchAll(q: string): Promise<SearchHit[]> {
  return rpc<SearchHit[]>("search", { q, lim: 30 }, []);
}

export type SitemapEntry ={ kind: "hacker" | "school" | "event" | "series"; slug: string; updated_at: string | null };

export async function getSitemapEntries(): Promise<SitemapEntry[]> {
  "use cache";
  cacheLife("published");
  cacheTag("ratings");
  return rpc<SitemapEntry[]>("sitemap_entries", {}, []);
}

export async function getSchoolOptions(): Promise<{ id: number; slug: string; name: string }[]> {
  "use cache";
  cacheLife("published");
  cacheTag("schools");
  const supabase = publicClient();
  if (!supabase) return [];
  // Only schools someone is in: the full list (~10k) is searched on /me, never listed.
  const { data, error } = await supabase.rpc("school_options");
  if (error) throw new Error(`schools: ${error.message}`);
  return (data ?? []).flatMap((s) => (s.id && s.slug && s.name ? [{ id: s.id, slug: s.slug, name: s.name }] : []));
}
