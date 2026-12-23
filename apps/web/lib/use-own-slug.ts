"use client";

import { useEffect, useState } from "react";

const hasSession = () => /(^|; )sb-[^=]*-auth-token/.test(document.cookie);

export function useOwnSlug(pathname: string): string | null {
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
