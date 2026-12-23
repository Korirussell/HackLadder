const event = (n, over = {}) => ({
  slug: `fake-hacks-${n}`,
  title: `Fake Hacks ${n}`,
  ends_on: `2026-1${n % 3}-0${(n % 8) + 1}`,
  location: "Faketown",
  is_online: false,
  teams: 120,
  elite: 9,
  win_odds: 180,
  event_rating: 1200 - n,
  event_tier: null,
  series_slug: "fake-hacks",
  ...over,
});

export const EVENTS = [1, 2, 3, 4].map((n) => event(n));

const person = (slug, name, rank, placements, events) => ({ slug, name, rank, placements, events, score: 1700 - rank * 10 });

export const PEOPLE = [
  person("fake-ana", "Fake Ana", 1, 3, 4),
  person("fake-bo", "Fake Bo", 2, 2, 3),
  person("fake-cy", "Fake Cy", 3, 0, 1),
];

export const ladderRow = (p) => ({
  rank: p.rank,
  total: PEOPLE.length,
  slug: p.slug,
  display_name: p.name,
  school_name: null,
  school_slug: null,
  score: p.score,
  events: p.events,
  placements: p.placements,
  month_change: 12,
  tier: "Legend",
  is_claimed: false,
  best_event_slug: p.placements ? EVENTS[0].slug : null,
  best_event_title: p.placements ? EVENTS[0].title : null,
  best_prize: p.placements ? "Best Overall" : null,
  provisional: p.events < 3,
});

const entry = (p, e, i) => ({
  slug: e.slug,
  title: e.title,
  ends_on: e.ends_on,
  project_id: i + 1,
  project: `Fake Project ${i + 1}`,
  project_slug: `fake-project-${i + 1}`,
  prize: i < p.placements ? "Best Overall" : null,
  tier: i < p.placements ? 1 : null,
  change: i < p.placements ? 60 : -8,
});

export function hackerPage(p, claimed) {
  const events = EVENTS.slice(0, p.events).map((e, i) => entry(p, e, i));
  const win = p.placements ? { slug: EVENTS[0].slug, title: EVENTS[0].title, prize: "Best Overall", win_odds: 180 } : null;
  return {
    slug: p.slug,
    display_name: p.name,
    is_claimed: claimed,
    profile_theme: null,
    avatar_path: null,
    layout: {},
    bio: null,
    links: {},
    school: null,
    usernames: [p.slug],
    rating: {
      score: p.score,
      events: p.events,
      placements: p.placements,
      grand_prizes: p.placements,
      percentile: p.rank,
      provisional: p.events < 3,
      last_event_on: "2026-12-01",
      mu: 25,
      sigma: 8,
    },
    rank: p.rank,
    board_size: PEOPLE.length,
    tier: "Legend",
    month_change: 12,
    history: events.map((e, i) => ({ ends_on: e.ends_on, score: 1000 + 60 * (i + 1), event: e.title })),
    events,
    trophies: events.filter((e) => e.tier).map((e) => ({ key: `${e.project_id}:Best Overall`, prize: "Best Overall", tier: 1, project_id: e.project_id, project: e.project, project_slug: e.project_slug, event_slug: e.slug, event: e.title, ends_on: e.ends_on })),
    teammates: PEOPLE.filter((o) => o !== p).map((o) => ({ slug: o.slug, name: o.name, events: 1 })),
    teammate_count: 2,
    best_crew: null,
    best_win: win,
    toughest_win: win,
    toughest_field: { slug: EVENTS[0].slug, title: EVENTS[0].title, teams: 120, event_rating: 1199 },
    active_since: "2026-01-01",
  };
}

export function eventPage(e) {
  return {
    ...e,
    url: `https://${e.slug}.example.com/`,
    organization: null,
    starts_on: e.ends_on,
    registrations: 500,
    prize_total_usd: 1000,
    is_mlh: true,
    winners_announced: true,
    projects: 120,
    prizes: 2,
    strength: { teams: 120, field_mean: 1050, top_field: 1500, elite: 9, win_odds: 180, event_rating: e.event_rating, judging: 0.2 },
    rank: 1,
    series: { slug: "fake-hacks", name: "Fake Hacks", editions: EVENTS },
    winners: [
      { title: "Fake Project 1", project_slug: "fake-project-1", tagline: null, tier: 1, prizes: ["Best Overall"], team_rating: 1500, members: [{ slug: "fake-ana", name: "Fake Ana" }] },
      { title: "Fake Project 2", project_slug: "fake-project-2", tagline: null, tier: 3, prizes: ["Fake Sponsor: Prize"], team_rating: 1200, members: [] },
    ],
  };
}
