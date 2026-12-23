import type { EventWinner } from "./pages";

const GROUP = { overall: 0, top: 1, track: 2, sponsor: 3, tech: 4 } as const;
const FIRST = 1;
const PLACED_WITHOUT_A_NUMBER = 4;
const PODIUM = 3;
const MOST_TIED = 12;

const ORDINALS: [RegExp, number][] = [
  [/\b(1st|first)\b/, 1],
  [/\b(2nd|second)\b/, 2],
  [/\b(3rd|third)\b/, 3],
];
const PLAIN = new Set(
  "1st first 2nd second 3rd third 4th fourth 5th fifth overall grand prize prizes place places winner winners winning best top hack hacks project projects team teams runner runners up finalist finalists general track in of the show and cash medals".split(" "),
);
const TRACK_PREFIX = /\b(track|category|theme|division)\b/;
const TECH = /\bbest use of\b|\bmlh\b/;
const NEWCOMER = /\bfirst[- ](time|timer|year|hack|hacker)\b/;

type Standing = { group: number; place: number };

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

function withoutHost(tokens: string[], eventTitle: string): string[] {
  const host = words(eventTitle).join("");
  const kept = [...tokens];
  for (let span = Math.min(4, kept.length); span > 0; span--) {
    if (span === 1 && PLAIN.has(kept[0])) continue;
    if (host.startsWith(kept.slice(0, span).join(""))) return kept.slice(span);
  }
  return kept;
}

function placeOf(name: string): number | null {
  const named = ORDINALS.filter(([pattern]) => pattern.test(name)).map(([, place]) => place);
  if (named.length > 1 || /\btop \d+/.test(name)) return PLACED_WITHOUT_A_NUMBER;
  if (named.length === 1) return named[0];
  if (/\brunners?[- ]?up\b/.test(name)) return 2;
  if (/\bfinalists?\b/.test(name)) return PLACED_WITHOUT_A_NUMBER;
  if (/\bgrand prize\b|\boverall\b|\bbest in show\b/.test(name)) return FIRST;
  return null;
}

export function standing(prize: string, tier: number, eventTitle: string): Standing {
  const name = prize
    .toLowerCase()
    .replace(/\([^)]*\)|\[(?!mlh)[^\]]*\]/g, " ")
    .replace(/\b(sponsored|presented|powered) by\b.*$/, " ");
  const place = placeOf(name);
  const isOverall = !NEWCOMER.test(name) && withoutHost(words(name), eventTitle).every((w) => PLAIN.has(w));
  if (isOverall && place !== null) return { group: GROUP.overall, place };
  if (TECH.test(name)) return { group: GROUP.tech, place: place ?? FIRST };
  const [prefix, rest] = name.split(/:(.*)/);
  const fromSponsor = rest !== undefined && !TRACK_PREFIX.test(prefix) && withoutHost(words(prefix), eventTitle).length > 0;
  return { group: fromSponsor ? Math.max(GROUP.sponsor, tier) : tier, place: place ?? FIRST };
}

const byStanding = (a: Standing, b: Standing) => a.group - b.group || a.place - b.place;

export type RankedWinner = EventWinner & { standing: Standing };

export function rankWinners(winners: EventWinner[], eventTitle: string): RankedWinner[] {
  return winners
    .map((w) => {
      const prizes = w.prizes
        .map((name) => ({ name, standing: standing(name, w.tier, eventTitle) }))
        .sort((a, b) => byStanding(a.standing, b.standing));
      return {
        ...w,
        prizes: prizes.map((p) => p.name),
        standing: prizes[0]?.standing ?? { group: w.tier, place: FIRST },
      };
    })
    .sort(
      (a, b) =>
        byStanding(a.standing, b.standing) ||
        b.prizes.length - a.prizes.length ||
        (b.team_rating ?? 0) - (a.team_rating ?? 0) ||
        a.project_slug.localeCompare(b.project_slug),
    );
}

export function podiumSize(ranked: RankedWinner[]): number {
  const overall = ranked.filter((w) => w.standing.group === GROUP.overall).length;
  return Math.min(ranked.length, overall > PODIUM && overall <= MOST_TIED ? overall : PODIUM);
}
