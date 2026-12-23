import type { EventRecap, SharedEvent } from "./pages";

export function separateCrews(crews: EventRecap["crews"]): EventRecap["crews"] {
  const seen = new Set<string>();
  return crews.filter((c) => {
    if (c.members.some((m) => seen.has(m.slug))) return false;
    c.members.forEach((m) => seen.add(m.slug));
    return true;
  });
}

const NOT_PLACED = 5;

export function tally(shared: SharedEvent[]): { a: number; b: number; even: number; together: number } {
  const score = { a: 0, b: 0, even: 0, together: 0 };
  for (const e of shared) {
    const a = e.a_tier ?? NOT_PLACED;
    const b = e.b_tier ?? NOT_PLACED;
    if (e.together) score.together += 1;
    else if (a < b) score.a += 1;
    else if (b < a) score.b += 1;
    else score.even += 1;
  }
  return score;
}
