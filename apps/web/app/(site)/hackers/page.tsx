import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { LadderTable } from "@/components/site/boards";
import { Empty, Pager } from "@/components/site/bits";
import { JumpToMe, ScrollToRow } from "@/components/site/jump-to-me";
import { LoadingWin } from "@/components/site/loading";
import { SectionHead, Win } from "@/components/os/window";
import { findHacker, getActiveYears, getLadder, getLadderPosition, getProvisionalCount, getSchoolOptions, PER_PAGE } from "@/lib/data";
import { num, pages } from "@/lib/format";
import { isFiltered, ladderHref, readLadderView } from "@/lib/ladder-view";

export const metadata: Metadata = {
  title: "The ladder",
  description: "Every hackathon hacker with a rated event, ranked by rating.",
  alternates: { canonical: "/hackers" },
};

export default function HackersPage(props: PageProps<"/hackers">) {
  return (
    <>
      <SectionHead as="h1" title="The ladder">
        Every hacker with a rated event in the last 18 months, by rating. Updated daily.
      </SectionHead>
      <Suspense fallback={<LoadingWin title="~/ladder" />}>
        <Ladder searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const FILTER = "rounded-md border border-line bg-win px-2 py-1 text-ink";

async function jumpTo(username: string): Promise<string> {
  const [slug, rank] = await Promise.all([findHacker(username), getLadderPosition(username)]);
  if (slug && rank) redirect(ladderHref({ page: Math.ceil(rank / PER_PAGE), me: slug }));
  return slug ? `${username} has no rated event in the last 18 months, so they aren't on the live ladder.` : `${username} isn't on HackLadder. Check the Devpost username.`;
}

async function Ladder({ searchParams }: Pick<PageProps<"/hackers">, "searchParams">) {
  const years = await getActiveYears();
  const view = readLadderView(await searchParams, years);
  const missing = view.find ? await jumpTo(view.find) : null;
  const [rows, provisional, schools] = await Promise.all([
    getLadder(view.page, {
      ...(view.school && { school: view.school }),
      ...(view.year && { activeYear: view.year }),
      established: view.established,
    }),
    getProvisionalCount(),
    getSchoolOptions(),
  ]);
  const total = rows[0]?.total ?? 0;
  const last = pages(total, PER_PAGE);
  const schoolName = schools.find((s) => s.slug === view.school)?.name;
  const filtered = isFiltered(view);
  const href = (page: number) => ladderHref({ ...view, page, me: null });

  return (
    <>
      <div className="sys mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-muted">
        <form action="/hackers" className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 rounded-md border border-line bg-win px-2.5 py-1 text-ink">
            <input type="checkbox" name="established" value="1" defaultChecked={view.established} className="accent-[var(--select)]" />
            established: 3+ events
          </label>
          <select name="year" aria-label="active year" defaultValue={view.year ?? ""} className={FILTER}>
            <option value="">active any year</option>
            {years.map((y) => (
              <option key={y} value={y}>
                active in {y}
              </option>
            ))}
          </select>
          {schools.length > 0 && (
            <select name="school" aria-label="school" defaultValue={view.school ?? ""} className={FILTER}>
              <option value="">all schools</option>
              {schools.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <button type="submit" className={`${FILTER} hover:border-ink`}>
            filter
          </button>
          {filtered && (
            <Link href="/hackers" className="hover:text-ink">
              clear
            </Link>
          )}
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <JumpToMe />
          <form action="/hackers" className="flex items-center gap-2">
            <input name="find" aria-label="Devpost username" placeholder="Devpost username" maxLength={80} spellCheck={false} autoComplete="off" className={`${FILTER} w-[170px]`} />
            <button type="submit" className={`${FILTER} hover:border-ink`}>
              find
            </button>
          </form>
        </div>
      </div>
      {missing && (
        <p role="alert" className="mb-4">
          {missing}
        </p>
      )}
      {view.me && <ScrollToRow id={`h-${view.me}`} />}
      <Win
        title={schoolName ? `~/ladder/${schoolName.toLowerCase()}` : "~/ladder"}
        meta="sorted by rating ↓"
        status={[
          `${num(total)} ${filtered ? "match" : `ranked · ${num(provisional)} provisional`}`,
          <Pager key="p" page={Math.min(view.page, last)} last={last} href={href} />,
        ]}
      >
        {rows.length ? (
          <LadderTable rows={rows} selectFirst={view.page === 1 && !filtered} highlight={view.me} />
        ) : view.page > 1 ? (
          <Empty action={<Link href={href(1)} className="underline">Back to page 1</Link>}>There&apos;s no page {view.page}.</Empty>
        ) : (
          <Empty>
            {filtered
              ? "Nobody matches those filters. Schools fill in as hackers claim their profiles."
              : "Nobody is rated yet. The ladder fills in as events are crawled and rated."}
          </Empty>
        )}
      </Win>
      <p className="mt-4 max-w-[70ch] text-[14px] text-muted">
        Everyone is ranked from their first rated event. With fewer than three events a rating is
        provisional: one result is a small sample. Hackers with no rated event in 18 months leave the live ladder and keep
        their profile.
      </p>
    </>
  );
}
