import { createServer } from "node:http";

import { EVENTS, eventPage, hackerPage, ladderRow, PEOPLE } from "./fake-people.mjs";

const PORT = 54329;
const CODE = "hl-FAKE-01";
const USER = { id: "00000000-0000-4000-8000-0000000000aa", email: "fake@example.com" };

const state = { claimed: null, hidden: new Set(), corrections: [], bioHasCode: false, counts: {} };
const reset = () => Object.assign(state, { claimed: null, hidden: new Set(), corrections: [], bioHasCode: false, counts: {} });

const visible = () => PEOPLE.filter((p) => !state.hidden.has(p.slug));
const person = (name) => visible().find((p) => p.slug === String(name).trim().toLowerCase()) ?? null;
const refuse = (message) => ({ status: 400, body: { code: "P0001", message } });
const mustExist = (name) => (person(name) ? null : refuse(`No Devpost account called "${name}" is on HackLadder yet. Check the spelling on your Devpost profile URL.`));
const code = (name) => ({ code: CODE, expires_at: new Date(Date.now() + 1.7e8).toISOString(), username: name, display_name: person(name)?.name });
const contender = (p) => ({ slug: p.slug, name: p.name, rank: p.rank, score: p.score, events: p.events, placements: p.placements, grand_prizes: p.placements, best_win: null });

const RPC = {
  site_stats: () => [{ hackers: 3, rated_hackers: 3, hackathons: 4, rated_events: 4, updated_at: null }],
  upcoming_events: () => [{ name: "Fake Future Hacks", starts_at: "2099-01-10T00:00:00Z", ends_at: "2099-01-12T00:00:00Z", location: "Faketown", website_url: null, format: "physical", country: "US" }],
  ladder: (a) => visible().filter((p) => !a.p_established || p.events >= 3).map(ladderRow),
  provisional_count: () => 1,
  school_board: () => [],
  school_seasons: () => [],
  school_options: () => [],
  event_board: () => EVENTS.map((e, i) => ({ ...e, rank: i + 1, total: EVENTS.length })),
  series_board: () => [{ rank: 1, slug: "fake-hacks", name: "Fake Hacks", editions: 4, rating: 1150, best_slug: EVENTS[0].slug, best_title: EVENTS[0].title }],
  crew_board: () => [{ rank: 1, members: PEOPLE.slice(0, 2).map((p) => ({ slug: p.slug, name: p.name })), size: 2, events: 3, placements: 2, overperformance: 0.2, score: 0.6 }],
  sitemap_entries: () => [],
  search: ({ q }) => visible().filter((p) => p.name.toLowerCase().includes(q.toLowerCase()) || p.slug.includes(q.toLowerCase())).map((p) => ({ kind: "hacker", slug: p.slug, name: p.name, username: p.slug, school: null, rank_score: p.score })),
  hacker_page: ({ p_slug }) => (person(p_slug) ? hackerPage(person(p_slug), state.claimed === p_slug) : null),
  event_page: ({ p_slug }) => (EVENTS.some((e) => e.slug === p_slug) ? eventPage(EVENTS.find((e) => e.slug === p_slug)) : null),
  event_recap: ({ p_slug }) => (EVENTS.some((e) => e.slug === p_slug) ? { slug: p_slug, climbs: [{ slug: "fake-ana", name: "Fake Ana", gain: 90, score: 1690 }], crews: [] } : null),
  series_page: ({ p_slug }) => (p_slug === "fake-hacks" ? { slug: p_slug, name: "Fake Hacks", strength: { editions: 4, rating: 1150, best_slug: EVENTS[0].slug, best_title: EVENTS[0].title }, editions: EVENTS } : null),
  find_hacker: ({ p_name }) => person(p_name)?.slug ?? null,
  ladder_position: ({ p_name }) => person(p_name)?.rank ?? null,
  head_to_head: ({ p_a, p_b }) => (person(p_a) && person(p_b) ? { slug: p_a, a: contender(person(p_a)), b: contender(person(p_b)), shared: [] } : null),
  count_event: ({ p_event }) => void (state.counts[p_event] = (state.counts[p_event] ?? 0) + 1),
  start_claim: ({ p_username }) => mustExist(p_username) ?? [{ attempt_id: 1, ...code(p_username) }],
  my_claim_attempts: () => [],
  my_merge_candidates: () => [],
  my_result_emails: () => false,
  my_github: () => null,
  verify_claim: () => {
    if (!state.bioHasCode) return "code_missing";
    state.claimed = "fake-ana";
    return "claimed";
  },
  request_removal: ({ p_username }) => {
    const missing = mustExist(p_username);
    if (!missing) state.hidden.add(p_username);
    return missing ?? "hidden";
  },
  start_removal: ({ p_username }) => [code(p_username)],
  verify_removal: () => (state.bioHasCode ? "removed" : "code_missing"),
};

const TABLES = {
  public_rank_tiers: () => [{ name: "Legend", top_percent: 1, top_n: null, position: 1 }],
  people: () => (state.claimed ? [{ id: 1, slug: state.claimed, display_name: "Fake Ana", bio: null, github_url: null, linkedin_url: null, website_url: null, school_id: null, hidden: false, profile_theme: null, avatar_path: null, profile_layout: {} }] : []),
  public_people: (query) => PEOPLE.filter((p) => query.get("slug") === `eq.${p.slug}`).map((p) => ({ id: p.rank })),
  corrections: () => state.corrections,
};

const TESTING = {
  reset,
  "bio-has-code": () => void (state.bioHasCode = true),
  state: () => ({ ...state, hidden: [...state.hidden] }),
};

async function answer(request) {
  const url = new URL(request.url, "http://localhost");
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  const [, area, , name, rpc] = url.pathname.split("/");
  if (area === "testing") return { status: 200, body: TESTING[url.pathname.split("/")[2]]() ?? null };
  if (area === "auth") return { status: 200, body: { ...USER, aud: "authenticated", role: "authenticated", identities: [], app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
  if (name === "rpc") {
    const result = RPC[rpc]?.(body);
    return result?.status ? result : { status: 200, body: result ?? null };
  }
  if (request.method === "POST") {
    state.corrections.push(body);
    return { status: 201, body: null };
  }
  const rows = TABLES[name]?.(url.searchParams) ?? [];
  if (!request.headers.accept?.includes("vnd.pgrst.object")) return { status: 200, body: rows };
  if (rows.length === 1) return { status: 200, body: rows[0] };
  return { status: 406, body: { code: "PGRST116", details: `The result contains ${rows.length} rows`, message: "Not one row" } };
}

createServer(async (request, response) => {
  const { status, body } = await answer(request);
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}).listen(PORT, "127.0.0.1");
