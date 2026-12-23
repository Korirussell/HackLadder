import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Win } from "@/components/os/window";
import { Empty, PageTitle } from "@/components/site/bits";
import { LoadingWin } from "@/components/site/loading";
import { ShareButton } from "@/components/site/share-button";
import { decodeSegment } from "@/lib/add";
import { getHeadToHead } from "@/lib/data";
import { isoDate, num, plural, tierLabel } from "@/lib/format";
import type { Contender, SharedEvent } from "@/lib/pages";
import { tally } from "@/lib/recap";

export const metadata: Metadata = { title: "Head to head", robots: { index: false, follow: false } };

export default function HeadToHeadPage(props: PageProps<"/compare/[a]/[b]">) {
  return (
    <Suspense fallback={<LoadingWin title="head_to_head" height={480} />}>
      <Compare params={props.params} />
    </Suspense>
  );
}

async function Compare({ params }: Pick<PageProps<"/compare/[a]/[b]">, "params">) {
  const { a, b } = await params;
  const [first, second] = [decodeSegment(a), decodeSegment(b)];
  const pair = first && second ? await getHeadToHead(first, second) : null;
  if (!pair) notFound();
  const score = tally(pair.shared);
  const versus = pair.shared.length - score.together;

  return (
    <>
      <PageTitle>
        {pair.a.name}
        <span className="text-muted"> vs </span>
        {pair.b.name}
      </PageTitle>
      <div className="grid grid-cols-2 gap-6 max-[980px]:gap-3">
        <Card c={pair.a} />
        <Card c={pair.b} />
      </div>
      <Win
        title="shared_events"
        className="mt-6"
        meta={plural(pair.shared.length, "event")}
        status={versus ? [`better finish: ${pair.a.name} ${score.a}, ${pair.b.name} ${score.b}, level ${score.even}`, score.together ? `${score.together} as teammates` : undefined] : undefined}
      >
        {pair.shared.length ? (
          <ol>
            {pair.shared.map((e) => (
              <Shared key={e.slug} e={e} names={[pair.a.name, pair.b.name]} />
            ))}
          </ol>
        ) : (
          <Empty>They haven&apos;t entered the same event yet.</Empty>
        )}
      </Win>
      <div className="mt-6">
        <ShareButton path={`/compare/${pair.a.slug}/${pair.b.slug}`} title={`${pair.a.name} vs ${pair.b.name}`} text={`${pair.a.name} vs ${pair.b.name} on HackLadder.`} />
      </div>
    </>
  );
}

function Card({ c }: { c: Contender }) {
  const placed = c.placements > 0;
  const rows = [
    ["events", num(c.events)],
    ["placed at", num(c.placements)],
    ["grand prizes", num(c.grand_prizes)],
  ];
  return (
    <Win title={c.slug}>
      <div className="p-[18px] max-[980px]:p-3.5">
        <b className="stat block text-[clamp(36px,6vw,72px)] leading-none">{placed ? num(c.score) : num(c.events)}</b>
        <span className="sys text-[11px] text-muted">{placed ? `rating${c.rank ? ` · #${num(c.rank)}` : ""}` : c.events === 1 ? "hackathon" : "hackathons"}</span>
      </div>
      <dl className="border-t border-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 border-b border-line px-[18px] py-2 last:border-b-0 max-[980px]:px-3.5">
            <dt className="sys text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-line px-[18px] py-2.5 max-[980px]:px-3.5">
        <Link href={`/h/${c.slug}`} className="font-semibold underline">
          Full profile
        </Link>
      </p>
    </Win>
  );
}

function Shared({ e, names }: { e: SharedEvent; names: [string, string] }) {
  const finish = (prize: string | null, tier: number | null) => prize ?? tierLabel(tier);
  return (
    <li className="border-b border-line px-3.5 py-3 last:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <Link href={`/e/${e.slug}`} className="text-[17px] font-bold tracking-[-0.03em] hover:underline">
          {e.title}
        </Link>
        <span className="sys text-[11.5px] text-muted">{isoDate(e.ends_on)}</span>
      </div>
      {e.together ? (
        <p className="text-[14px] text-muted">
          Teammates on {e.a_project}: {finish(e.a_prize, e.a_tier)}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 text-[14px]">
          <p>
            <span className="text-muted">{names[0]}:</span> {finish(e.a_prize, e.a_tier)}
          </p>
          <p>
            <span className="text-muted">{names[1]}:</span> {finish(e.b_prize, e.b_tier)}
          </p>
        </div>
      )}
    </li>
  );
}
