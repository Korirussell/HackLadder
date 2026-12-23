"use client";

import { useEffect } from "react";

import { count } from "@/lib/count-client";
import type { Counted } from "@/lib/counts";

export function CountView({ event }: { event: Counted }) {
  useEffect(() => count(event), [event]);
  return null;
}
