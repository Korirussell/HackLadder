"use client";

import { useEffect, useState } from "react";

import { warpPaths } from "@/lib/warp";

/** The warped grid behind everything (§4.3), redrawn to the viewport on resize. */
export function Wallpaper() {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSize({ w: innerWidth, h: innerHeight }));
    };
    measure();
    addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", measure);
    };
  }, []);
  // Drawn only in the browser. A server-rendered 1440×900 copy was ~51 KB of path data in every
  // page's HTML (42% of a profile), billed in every ISR write and origin transfer, and replaced by
  // the viewport-sized one on the first frame anyway (§15 2026-12-16).
  if (!size) return null;
  const { w, h } = size;
  return (
    <svg
      aria-hidden="true"
      className="warp pointer-events-none fixed inset-0 z-0 size-full"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
    >
      {warpPaths(w, h, 56, 0.22).map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
