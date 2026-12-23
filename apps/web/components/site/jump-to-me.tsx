"use client";

import Link from "next/link";
import { useEffect } from "react";

import { useOwnSlug } from "@/lib/use-own-slug";

export function JumpToMe() {
  const slug = useOwnSlug("/hackers");
  if (!slug) return null;
  return (
    <Link href={`/hackers?find=${encodeURIComponent(slug)}`} prefetch={false} className="rounded-md bg-ink px-2.5 py-1 font-semibold text-bg hover:opacity-90">
      jump to me
    </Link>
  );
}

export function ScrollToRow({ id }: { id: string }) {
  useEffect(() => document.getElementById(id)?.scrollIntoView({ block: "center" }), [id]);
  return null;
}
