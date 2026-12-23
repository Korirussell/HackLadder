import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Chip, Screen, Win } from "@/components/os/window";
import { Button, Climb, Empty, PageTitle } from "@/components/site/bits";
import { LoadingWin } from "@/components/site/loading";
import { ShareButton } from "@/components/site/share-button";
import { getEvent, getEventBoard, getRecap } from "@/lib/data";
import { dateRange, devpostProject, num, odds, plural, tierLabel } from "@/lib/format";
import { podiumSize, rankWinners } from "@/lib/podium";
import { separateCrews } from "@/lib/recap";
import { staticSlugs } from "@/lib/static-params";

export async function generateStaticParams() {
  return staticSlugs(async () => (await getEventBoard(1, {}, 3)).map((e) => e.slug));
}

export async function generateMetadata({ params }: PageProps<"/e/[slug]/recap">): Promise<Metadata> {
  const { slug } = await params;
  const e = await getEvent(slug);
  if (!e?.strength) return { title: "Not found", robots: { index: false } };
  const line = `${plural(e.strength.teams, "team")}, ${num(e.strength.elite)} elite, ${odds(e.strength.win_odds)} for a strong team`;
  return {
    title: `${e.title} recap`,
    description: `${e.title} in numbers: ${line}. Winners, biggest climbs and crews.`,
    alternates: { canonical: `/e/${e.slug}/recap` },
    openGraph: { title: `${e.title} recap · HackLadder`, description: line, images: [`/og/e/${e.slug}`] },
  };
}

export default function RecapPage(props: PageProps<"/e/[slug]/recap">) {
  return (
    <Suspense fallback={<LoadingWin title="recap.mov" height={520} />}>
      <Recap params={props.params} />
    </Suspense>
  );
}

async function Recap({ params }: Pick<PageProps<"/e/[slug]/recap">, "params">) {
  const { slug } = await params;
  const [e, recap] = await Promise.all([getEvent(slug), getRecap(slug)]);
  if (!e?.strength || !recap) notFound();
  const winners = rankWinners(e.winners, e.title);
  const podium = winners.slice(0, podiumSize(winners));
  const crews = separateCrews(recap.crews);

  return (
    <>
      <PageTitle
        chips={
          <>
            <Chip accent>recap</Chip>
            <Chip>{dateRange(e.starts_on, e.ends_on)}</Chip>
            <Chip>{e.is_online ? "Online" : (e.location ?? "In person")}</Chip>
          </>
        }
      >
        {e.title}
      </PageTitle>
      <div className="grid grid-cols-[1.2fr_1fr] items-start gap-6 max-[980px]:grid-cols-1">
        <div className="grid gap-6">
          <Win title="difficulty" meta={e.rank ? `#${num(e.rank)} hardest to win` : undefined}>
            <Screen className="m-3.5">
              <div className="p-[22px]">
                <b className="stat block text-[clamp(72px,9vw,140px)] leading-[0.85]">{odds(e.strength.win_odds)}</b>
                <p className="mt-3 text-muted">
                  for a strong team, against {plural(e.strength.teams, "team")} and {num(e.strength.elite)} elite hackers
                </p>
              </div>
            </Screen>
          </Win>
          <Win title="winners">
            {podium.length ? (
              <ol>
                {podium.map((w) => (
                  <li key={w.project_slug} className="border-b border-line px-3.5 py-3 last:border-b-0">
                    <span className="sys text-[11px] text-muted">{w.prizes[0] ?? tierLabel(w.tier)}</span>
                    <a href={devpostProject(w.project_slug)} target="_blank" rel="noreferrer" className="block text-[20px] font-extrabold tracking-[-0.03em] hover:underline">
                      {w.title}
                    </a>
                    <span className="text-[13px] text-muted">{w.members.map((m) => m.name).join(", ")}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty>No winners on record.</Empty>
            )}
          </Win>
        </div>
        <div className="grid gap-6">
          <Win title="biggest_climbs">
            {recap.climbs.length ? (
              recap.climbs.map((c) => (
                <Link
                  key={c.slug}
                  href={`/h/${c.slug}`}
                  className="flex items-baseline justify-between gap-3 border-b border-line px-3.5 py-2.5 last:border-b-0 hover:bg-[color-mix(in_srgb,var(--chrome)_50%,transparent)]"
                >
                  <b className="font-semibold">{c.name}</b>
                  <span className="sys whitespace-nowrap">
                    <Climb value={c.gain} /> <span className="text-muted">to {num(c.score)}</span>
                  </span>
                </Link>
              ))
            ) : (
              <Empty>No climbs at this event.</Empty>
            )}
          </Win>
          {crews.length > 0 && (
            <Win title="crews" meta="regulars who teamed up">
              {crews.map((c) => (
                <div key={c.members.map((m) => m.slug).join()} className="border-b border-line px-3.5 py-2.5 last:border-b-0">
                  <b className="font-semibold">{c.members.map((m) => m.name).join(", ")}</b>
                  <span className="sys block text-[11.5px] text-muted">
                    {plural(c.events, "event")} together, placed at {num(c.placements)}
                  </span>
                </div>
              ))}
            </Win>
          )}
          <div className="flex flex-wrap gap-2.5 rounded-win border border-line bg-win p-[22px] shadow-win">
            <ShareButton
              path={`/e/${e.slug}/recap`}
              image={`/og/e/${e.slug}`}
              title={`${e.title} recap`}
              text={`${e.title}: ${odds(e.strength.win_odds)} for a strong team, against ${plural(e.strength.teams, "team")}.`}
            />
            <Button href={`/e/${e.slug}`} alt>
              Full results
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
