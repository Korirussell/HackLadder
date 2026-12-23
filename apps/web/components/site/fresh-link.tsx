"use client";

import type { MouseEvent, ReactNode } from "react";

const TRIES = 8;
const PAUSE_MS = 250;

const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
const read = (href: string) => fetch(href).then((response) => response.text()).catch(() => "");

async function rebuilt(href: string, contains: string) {
  for (let i = 0; i < TRIES; i++) {
    if ((await read(href)).includes(contains)) return;
    await pause();
  }
}

// Next.js 16.4 answers the first request after updateTag() with the old page, or with only its
// shell on a client-side navigation, which crashes React (#412). That request also starts the
// rebuild, so make it here and open the page once it has caught up.
export function FreshLink({ href, contains = "", className, children }: { href: string; contains?: string; className?: string; children: ReactNode }) {
  async function open(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    await rebuilt(href, contains);
    window.location.assign(href);
  }
  return (
    <a href={href} className={className} onClick={open}>
      {children}
    </a>
  );
}
