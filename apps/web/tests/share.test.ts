import { readFile } from "node:fs/promises";
import { join } from "node:path";

import pixelmatch from "pixelmatch";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Card } from "@/lib/og";
import type { HackerPage, SharedEvent } from "@/lib/pages";
import { separateCrews, tally } from "@/lib/recap";
import { proudLine, shareTargets, shareText } from "@/lib/share-line";

vi.mock("server-only", () => ({}));

const hacker = (over: Partial<HackerPage>) =>
  ({
    display_name: "Test Person",
    events: [{ slug: "e", tier: null }],
    teammates: [],
    best_crew: null,
    best_win: null,
    toughest_win: null,
    toughest_field: null,
    rating: null,
    rank: null,
    board_size: 1000,
    ...over,
  }) as unknown as HackerPage;

const win = { slug: "e", title: "Test Hacks", prize: "Best Overall", win_odds: null };

describe("the proudest true line", () => {
  it("prefers a win, then the toughest field, a crew, and events entered", () => {
    const field = { slug: "f", title: "Big Hacks", teams: 300, event_rating: 1200 };
    const crew = { members: [], events: 4, score: 1 };
    expect(proudLine(hacker({ best_win: win, events: [{ slug: "e", tier: 1 }] as HackerPage["events"], toughest_field: field }))).toBe("Won Test Hacks");
    expect(proudLine(hacker({ best_win: win, events: [{ slug: "e", tier: 3 }] as HackerPage["events"] }))).toBe("Placed at Test Hacks");
    expect(proudLine(hacker({ toughest_field: field, best_crew: crew }))).toBe("Built at Big Hacks, against 300 teams");
    expect(proudLine(hacker({ best_crew: crew }))).toBe("4 hackathons with the same crew");
    expect(proudLine(hacker({}))).toBe("1 hackathon entered");
  });

  it("mentions rank only when it flatters", () => {
    const rating = { percentile: 2, placements: 1 } as HackerPage["rating"];
    expect(shareText(hacker({ rank: 20, rating }))).toContain("Ranked #20 of 1,000");
    expect(shareText(hacker({ rank: 800, rating: { ...rating!, percentile: 80 } }))).not.toContain("Ranked");
  });

  it("encodes links for each network", () => {
    const t = shareTargets("https://www.hackladder.com/h/a", "Won A & B");
    expect(new URL(t.x).searchParams.get("text")).toBe("Won A & B");
    expect(new URL(t.linkedin).searchParams.get("url")).toBe("https://www.hackladder.com/h/a");
  });
});

describe("recap and head to head", () => {
  it("never lists one person in two crews", () => {
    const m = (slug: string) => ({ slug, name: slug });
    const crews = [
      { members: [m("a"), m("b")], events: 9, placements: 7 },
      { members: [m("a"), m("b"), m("c")], events: 6, placements: 6 },
      { members: [m("d"), m("e")], events: 3, placements: 1 },
    ];
    expect(separateCrews(crews).map((c) => c.events)).toEqual([9, 3]);
  });

  it("counts better finishes, ties and shared teams", () => {
    const e = (a: number | null, b: number | null, together = false) => ({ a_tier: a, b_tier: b, together }) as SharedEvent;
    expect(tally([e(1, 2), e(null, 3), e(null, null), e(2, 2, true)])).toEqual({ a: 1, b: 1, even: 1, together: 1 });
  });
});

const CARDS: Record<string, { card: Card; theme: "sakura" | "midnight" }> = {
  "no-photo": {
    theme: "sakura",
    card: { file: "test_person.card", meta: "Hall of Fame", numeral: "#7", chip: "Top 0.02%", title: "Test Person", lines: ["Rating 1,608 · placed at 4 of 4", "1 grand prize · 5 placing prizes", "Won Test Hacks 2026"], status: ["hackladder.com", "/h/test-person"] },
  },
  "photo-long-name": {
    theme: "midnight",
    card: { file: "long.card", numeral: "#12,345", chip: "Top 25%", title: "Wilhelmina Featherstonehaugh-Montgomery Łukasiewicz", image: "https://photos.test/a.webp", lines: ["Rating 1,120 · placed at 2 of 14", "Placed at The Extremely Long Name Hackathon of Northern Somewhere 2026"], status: ["hackladder.com", "/h/long"] },
  },
  "never-placed": {
    theme: "sakura",
    card: { file: "new.card", numeral: "3", chip: "hackathons", title: "New Hacker", lines: ["Built at Test Western 4, against 104 teams", "4 teammates"], status: ["hackladder.com", "/h/new"] },
  },
};
const SNAPSHOTS = join(__dirname, "share-cards");
const ALLOWED_DIFFERENCE = 0.005;

describe("share card images", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(Object.entries(CARDS))("%s matches its snapshot", async (name, { card, theme }) => {
    const webp = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#00aa55" } }).webp().toBuffer();
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", (url: string | URL | Request, init?: RequestInit) =>
      String(url).startsWith("https://photos.test/") ? Promise.resolve(new Response(new Uint8Array(webp))) : real(url, init),
    );
    const { renderCard } = await import("@/lib/og");
    const png = Buffer.from(await (await renderCard(card, theme)).arrayBuffer());
    const file = join(SNAPSHOTS, `${name}.png`);
    if (process.env.UPDATE_SHARE_CARDS) await sharp(png).toFile(file);
    const pixels = (image: Buffer) => sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const [now, before] = await Promise.all([pixels(png), pixels(await readFile(file))]);
    expect(now.info.width).toBe(1200);
    const different = pixelmatch(now.data, before.data, undefined, 1200, 630, { threshold: 0.2 });
    expect(different / (1200 * 630)).toBeLessThan(ALLOWED_DIFFERENCE);
  }, 20_000);
});
