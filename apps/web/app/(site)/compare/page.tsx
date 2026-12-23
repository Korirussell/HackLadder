import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { SectionHead, Win } from "@/components/os/window";
import { altButtonClass, fieldClass } from "@/components/site/bits";
import { asUsername } from "@/lib/add";
import { findHacker } from "@/lib/data";

export const metadata: Metadata = { title: "Head to head", robots: { index: false } };

export default function ComparePage(props: PageProps<"/compare">) {
  return (
    <>
      <SectionHead as="h1" title="Head to head">
        Two hackers, side by side, and every event they both entered.
      </SectionHead>
      <Suspense fallback={null}>
        <Picker searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Picker({ searchParams }: Pick<PageProps<"/compare">, "searchParams">) {
  const sp = await searchParams;
  const typed = (k: "a" | "b") => (typeof sp[k] === "string" ? sp[k].slice(0, 200) : "");
  const find = async (raw: string) => {
    const name = asUsername(raw);
    return name ? findHacker(name) : null;
  };
  const [a, b] = await Promise.all([find(typed("a")), find(typed("b"))]);
  if (a && b && a !== b) redirect(`/compare/${encodeURIComponent(a)}/${encodeURIComponent(b)}`);
  const missing = [typed("a") && !a && typed("a"), typed("b") && !b && typed("b")].filter(Boolean);
  const problem = missing.length ? `${missing.join(" and ")} isn't on HackLadder. Check the Devpost username.` : a && a === b ? "Pick two different people." : null;

  return (
    <div className="max-w-[640px]">
      <Win title="head_to_head.app">
        <form action="/compare" className="grid gap-3 p-[22px]">
          {(["a", "b"] as const).map((k) => (
            <label key={k} className="grid gap-1.5">
              <span className="font-semibold">{k === "a" ? "Devpost username" : "Compare with"}</span>
              <input name={k} defaultValue={typed(k)} required maxLength={80} autoComplete="off" spellCheck={false} className={fieldClass} />
            </label>
          ))}
          {problem && <p role="alert">{problem}</p>}
          <div>
            <button type="submit" className={altButtonClass}>
              Compare
            </button>
          </div>
        </form>
      </Win>
    </div>
  );
}
