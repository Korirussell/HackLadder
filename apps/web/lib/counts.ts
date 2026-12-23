export const COUNTED = ["search", "profile_view", "add_submitted", "claim_started", "claim_verified", "share"] as const;
export type Counted = (typeof COUNTED)[number];

export const COUNT_LABEL: Record<Counted, string> = {
  search: "searches",
  profile_view: "profile views",
  add_submitted: "add yourself",
  claim_started: "claims started",
  claim_verified: "claims verified",
  share: "shares",
};

const FROM_BROWSER: readonly Counted[] = ["search", "profile_view", "share"];
const BOT = /bot\b|bot\/|crawl|spider|slurp|preview|headless|lighthouse|python|curl|wget|monitor|scrap|fetch/i;

export function isBot(userAgent: string | null): boolean {
  return !userAgent || BOT.test(userAgent);
}

export function browserEvent(raw: string): Counted | null {
  return FROM_BROWSER.find((e) => e === raw) ?? null;
}

export function sameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin || !host || !URL.canParse(origin)) return false;
  return new URL(origin).host === host;
}

export type DayCounts = { day: string } & Record<Counted, number>;

export function byDay(rows: { day: string; event: string; total: number }[]): DayCounts[] {
  const days = new Map<string, DayCounts>();
  for (const r of rows) {
    const day = days.get(r.day) ?? { day: r.day, ...(Object.fromEntries(COUNTED.map((e) => [e, 0])) as Record<Counted, number>) };
    const event = COUNTED.find((e) => e === r.event);
    if (event) day[event] = r.total;
    days.set(r.day, day);
  }
  return [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
}
