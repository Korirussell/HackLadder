"use client";

import { type ReactNode, useEffect } from "react";

import { count } from "@/lib/count-client";
import type { Counted } from "@/lib/counts";

export function CountView({ event }: { event: Counted }) {
  useEffect(() => count(event), [event]);
  return null;
}

export function CountClicks({ event, children }: { event: Counted; children: ReactNode }) {
  return (
    <span className="contents" onClickCapture={() => count(event)}>
      {children}
    </span>
  );
}
