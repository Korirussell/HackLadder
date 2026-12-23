"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { useOwnSlug } from "@/lib/use-own-slug";

import { showsClaim } from "./nav";

const CLASS =
  "fixed top-[calc(var(--spacing-menu)+16px)] right-5 z-20 inline-flex items-center rounded-xl bg-ink px-4 py-[11px] text-[15px] font-bold text-bg max-[980px]:top-[calc(var(--spacing-menu)+12px)] max-[980px]:right-4 max-[980px]:px-[13px] max-[980px]:py-[9px] max-[980px]:text-[14px]";

function Active() {
  const pathname = usePathname();
  const slug = useOwnSlug(pathname);
  if (slug && pathname !== `/h/${slug}` && !pathname.startsWith("/me")) {
    return (
      <nav aria-label="Your profile">
        <Link href={`/h/${slug}`} className={CLASS}>
          Your profile
        </Link>
      </nav>
    );
  }
  if (slug || !showsClaim(pathname)) return null;
  return (
    <nav aria-label="Claim">
      <Link href="/claim" className={CLASS}>
        Claim your profile
      </Link>
    </nav>
  );
}

export function ClaimButton() {
  return (
    <Suspense fallback={null}>
      <Active />
    </Suspense>
  );
}
