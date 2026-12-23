"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { showsClaim } from "./nav";

const CLASS =
  "fixed top-[calc(var(--spacing-menu)+16px)] right-5 z-20 inline-flex items-center rounded-xl bg-ink px-4 py-[11px] text-[15px] font-bold text-bg max-[980px]:top-[calc(var(--spacing-menu)+12px)] max-[980px]:right-4 max-[980px]:px-[13px] max-[980px]:py-[9px] max-[980px]:text-[14px]";

const hasSession = () => /(^|; )sb-[^=]*-auth-token/.test(document.cookie);

function useOwnSlug(pathname: string) {
  const [slug, setSlug] = useState<string | null>(null);
  useEffect(() => {
    if (!hasSession()) return;
    const ctrl = new AbortController();
    fetch("/api/me", { signal: ctrl.signal })
      .then((r) => r.json())
      .then((me: { slug: string | null }) => setSlug(me.slug))
      .catch(() => {});
    return () => ctrl.abort();
  }, [pathname]);
  return slug;
}

function Active() {
  const pathname = usePathname();
  const slug = useOwnSlug(pathname);
  if (slug && pathname !== `/h/${slug}` && !pathname.startsWith("/me")) {
    return (
      <Link href={`/h/${slug}`} className={CLASS}>
        Your profile
      </Link>
    );
  }
  if (slug || !showsClaim(pathname)) return null;
  return (
    <Link href="/claim" className={CLASS}>
      Claim your profile
    </Link>
  );
}

export function ClaimButton() {
  return (
    <Suspense fallback={null}>
      <Active />
    </Suspense>
  );
}
