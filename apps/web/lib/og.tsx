import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import sharp from "sharp";

import { type ThemeId } from "./theme";
import { warpPaths } from "./warp";

// 1200x630 share cards styled as an OS window on the warped grid (§10). Satori can't read CSS
// variables, so each theme's tokens are repeated here; tests/og.test.ts keeps them equal to
// globals.css. The mark always uses the official orange (§4.8).

type Palette = { bg: string; grid: string; win: string; chrome: string; ink: string; muted: string; line: string; accent: string; accentInk: string };

export const OG_PALETTES: Record<ThemeId, Palette> = {
  sakura: { bg: "#ECE8FA", grid: "#D3CBF0", win: "#FFFFFF", chrome: "#E4DEF8", ink: "#1B1530", muted: "#6C6488", line: "#DCD4F5", accent: "#FF3D7F", accentInk: "#FFFFFF" },
  midnight: { bg: "#050507", grid: "#1E1E2A", win: "#0F0F15", chrome: "#191922", ink: "#F3F1FA", muted: "#8E8AA3", line: "#26263A", accent: "#FF2E93", accentInk: "#0B0B0F" },
};

const W = 1200;
const H = 630;
const GRID = warpPaths(W, H, 56, 0.22);

type Font = { name: string; data: Buffer; weight: 400 | 500 | 800; style: "normal" };

const FONT_FILES = [
  { name: "Bricolage", weight: 800, file: "bricolage-grotesque-latin-800-normal.woff" },
  { name: "Bricolage", weight: 400, file: "bricolage-grotesque-latin-400-normal.woff" },
  { name: "Bricolage Extended", weight: 800, file: "bricolage-grotesque-latin-ext-800-normal.woff" },
  { name: "Bricolage Extended", weight: 400, file: "bricolage-grotesque-latin-ext-400-normal.woff" },
  { name: "Plex", weight: 500, file: "ibm-plex-mono-latin-500-normal.woff" },
  { name: "Plex Extended", weight: 500, file: "ibm-plex-mono-latin-ext-500-normal.woff" },
] as const;

let fonts: Promise<Font[]> | null = null;

function getFonts(): Promise<Font[]> {
  fonts ??= Promise.all(
    FONT_FILES.map(async ({ name, weight, file }) => ({
      name,
      weight,
      style: "normal" as const,
      data: await readFile(join(process.cwd(), "assets/fonts", file)),
    })),
  );
  return fonts;
}

const SANS = "Bricolage, Bricolage Extended";
const MONO = "Plex, Plex Extended";
const PHOTO = 176;

async function photoAsPng(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const png = await sharp(Buffer.from(await res.arrayBuffer())).resize(PHOTO * 2, PHOTO * 2, { fit: "cover" }).png().toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

function titleSize(title: string): number {
  if (title.length > 34) return 54;
  if (title.length > 22) return 68;
  return title.length > 14 ? 92 : 118;
}

export type Card = {
  file: string;
  meta?: string;
  numeral?: string;
  title: string;
  lines: string[];
  chip?: string;
  image?: string; // a claimed owner's photo (public URL)
  status: [string, string];
};

export async function renderCard(card: Card, theme: ThemeId = "sakura"): Promise<ImageResponse> {
  const p = OG_PALETTES[theme];
  const [loaded, photo] = await Promise.all([getFonts(), card.image ? photoAsPng(card.image) : null]);

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", background: p.bg, position: "relative", fontFamily: SANS }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", top: 0, left: 0 }}>
          {GRID.map((d, i) => (
            <path key={i} d={d} fill="none" stroke={p.grid} strokeWidth={1.2} />
          ))}
        </svg>
        <div
          style={{
            position: "absolute",
            top: 56,
            left: 64,
            right: 64,
            bottom: 56,
            display: "flex",
            flexDirection: "column",
            background: p.win,
            border: `2px solid ${p.line}`,
            borderRadius: 22,
            overflow: "hidden",
          }}
        >
          <Bar p={p}>
            <span>{card.file}</span>
            {card.meta && <span style={{ marginLeft: "auto", color: p.muted }}>{card.meta}</span>}
          </Bar>
          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 44, padding: "0 52px" }}>
            {(photo || card.numeral) && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, flexShrink: 0 }}>
                {photo && (
                  // eslint-disable-next-line @next/next/no-img-element -- rendered by Satori, not the browser
                  <img src={photo} alt="" width={PHOTO} height={PHOTO} style={{ borderRadius: 40, border: `2px solid ${p.line}` }} />
                )}
                {card.numeral && (
                  <div
                    style={{
                      fontSize: photo ? 84 : card.numeral.length > 6 ? 104 : card.numeral.length > 4 ? 150 : 210,
                      fontWeight: 800,
                      letterSpacing: "-0.07em",
                      color: p.ink,
                      lineHeight: 1,
                    }}
                  >
                    {card.numeral}
                  </div>
                )}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1, minWidth: 0 }}>
              {card.chip && (
                <div style={{ display: "flex" }}>
                  <span style={{ fontFamily: MONO, fontSize: 24, background: p.accent, color: p.accentInk, borderRadius: 999, padding: "6px 18px" }}>
                    {card.chip}
                  </span>
                </div>
              )}
              <div style={{ display: "block", fontSize: titleSize(card.title), fontWeight: 800, letterSpacing: "-0.05em", color: p.ink, lineHeight: 0.95, lineClamp: 2 }}>{card.title}</div>
              {card.lines.slice(0, 3).map((l) => (
                <div key={l} style={{ display: "block", fontSize: 32, color: p.muted, fontWeight: 400, lineClamp: 1 }}>
                  {l}
                </div>
              ))}
            </div>
          </div>
          <div
            style={{
              height: 52,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 24px",
              borderTop: `2px solid ${p.line}`,
              background: p.chrome,
              fontFamily: MONO,
              fontSize: 21,
              color: p.muted,
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <MarkGlyph rail={p.ink} rung={p.accent} />
              {card.status[0]}
            </span>
            <span>{card.status[1]}</span>
          </div>
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: loaded,
      // A week at the CDN, matching the weekly refresh: at one day, crawlers walking ~170k cards
      // missed 99.8% of the time and every miss was a fresh image render (§15 2026-12-16).
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=604800, stale-while-revalidate=2592000" },
    },
  );
}

function Bar({ p, children }: { p: Palette; children: ReactNode }) {
  return (
    <div
      style={{
        height: 56,
        display: "flex",
        alignItems: "center",
        gap: 16,
        padding: "0 22px",
        background: p.chrome,
        borderBottom: `2px solid ${p.line}`,
        fontFamily: MONO,
        fontSize: 22,
        color: p.ink,
      }}
    >
      <span style={{ display: "flex", gap: 10 }}>
        <span style={{ width: 18, height: 18, borderRadius: 9, background: p.accent }} />
        <span style={{ width: 18, height: 18, borderRadius: 9, background: p.line }} />
        <span style={{ width: 18, height: 18, borderRadius: 9, background: p.line }} />
      </span>
      {children}
    </div>
  );
}

function MarkGlyph({ rail, rung }: { rail: string; rung: string }) {
  return (
    <svg width={30} height={30} viewBox="0 0 100 100">
      <g transform="translate(10.628 0) skewX(-12)">
        <rect x="20" y="8" width="19" height="84" rx="3" fill={rail} />
        <rect x="61" y="8" width="19" height="84" rx="3" fill={rail} />
        <rect x="38" y="54" width="24" height="12" fill={rail} />
        <rect x="38" y="24" width="24" height="12" fill={rung} />
      </g>
    </svg>
  );
}
