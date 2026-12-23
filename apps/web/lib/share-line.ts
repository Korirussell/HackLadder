import { num, plural } from "./format";
import type { HackerPage } from "./pages";

const TOP_SHARE = 25;

function win(h: HackerPage): string | null {
  const best = h.best_win ?? h.toughest_win;
  if (!best) return null;
  const tier = h.events.find((e) => e.slug === best.slug)?.tier;
  return tier === 1 ? `Won ${best.title}` : `Placed at ${best.title}`;
}

export function proudLine(h: HackerPage): string {
  const crew = h.best_crew;
  return (
    win(h) ??
    (h.toughest_field ? `Built at ${h.toughest_field.title}, against ${plural(h.toughest_field.teams, "team")}` : null) ??
    (crew ? `${plural(crew.events, "hackathon")} with the same crew` : null) ??
    `${plural(h.events.length, "hackathon")} entered`
  );
}

export function shareText(h: HackerPage): string {
  const percentile = h.rating?.percentile;
  const ranked = h.rank && percentile != null && percentile <= TOP_SHARE ? `Ranked #${num(h.rank)} of ${num(h.board_size)} hackathon hackers.` : null;
  return [`${proudLine(h)}.`, ranked].filter(Boolean).join(" ");
}

export function shareTargets(url: string, text: string) {
  const q = (params: Record<string, string>) => new URLSearchParams(params).toString();
  return {
    x: `https://x.com/intent/post?${q({ text, url })}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?${q({ url })}`,
  };
}
