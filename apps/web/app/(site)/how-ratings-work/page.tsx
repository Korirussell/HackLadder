import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { SectionHead, Win } from "@/components/os/window";
import { getRankTiers } from "@/lib/data";

export const metadata: Metadata = {
  title: "How ratings work",
  description: "HackLadder's rating model in plain language: every win is weighted by who you beat.",
  alternates: { canonical: "/how-ratings-work" },
};

const COMPARISON = [
  { test: "Agrees with true skill, many events each", published: "0.69", rate: "0.66", replaced: "0.61" },
  { test: "Agrees with true skill, mostly one event each", published: "0.40", rate: "0.27", replaced: "0.35" },
  { test: "Truly strong hackers in the top 50", published: "76%", rate: "41%", replaced: "53%" },
  { test: "Real events: placing team was rated higher", published: "60%", rate: "59%", replaced: "59%" },
];

export default async function Method() {
  const tiers = await getRankTiers();
  return (
    <>
      <SectionHead as="h1" title="How ratings work">
        Plain language first. The math is underneath, for anyone who wants to check it.
      </SectionHead>

      <div className="grid max-w-[880px] gap-6">
        <Win title="readme.txt">
          <div className="grid gap-4 p-[22px] text-[17px] leading-[1.55]">
            <p>
              <b>Every win is weighted by who you beat.</b> Taking first against a room of past winners moves your rating far
              more than winning a small event nobody strong entered.
            </p>
            <p>
              Each hackathon becomes a ranking of every team that submitted: grand prizes first, then main-track winners, then
              sponsor prizes, then tech prizes like &ldquo;best use of&rdquo;, then everyone who submitted and didn&apos;t place, tied.
              Your team&apos;s result updates every member&apos;s rating, in date order from the first event. A surprising result
              moves you more than an expected one, and events under 50 teams count for less.
            </p>
            <p>
              Everyone starts at <b>1,000</b>, and the number never goes below it. Entering an event without placing never
              shows as a loss. It does count as information: between two hackers with the same wins, the one who needed
              fewer tries usually ranks higher.
            </p>
            <p>
              You&apos;re <b>ranked from your first rated event</b>. With fewer than three events your rating is marked{" "}
              <b>provisional</b>, because one result is a small sample. A very strong first result can still reach the top
              50; use the established filter on the ladder to see only hackers with three or more. If you haven&apos;t
              competed in 18 months you leave the live ladder, but your rating never decays.
            </p>
            <p>
              Ratings count <b>in-person MLH member events</b>, plus events an admin adds by hand. Open online jams don&apos;t count:
              they let the same project be resubmitted to farm results. High-school events never count, and their entrants are
              never shown.
            </p>
            <p>Ratings are rebuilt from scratch, usually every day, from public Devpost results. Nobody edits a rating by hand.</p>
          </div>
        </Win>

        <Win title="rank_tiers" meta="named bands over ranked hackers">
          {tiers.map((t) => (
            <div key={t.name} className="flex justify-between gap-4 border-b border-line px-3.5 py-2.5 last:border-b-0">
              <b className="font-semibold">{t.name}</b>
              <span className="sys text-muted">
                {t.top_n ? `top ${t.top_n} overall` : t.top_percent ? `top ${t.top_percent}%` : "everyone else"}
              </span>
            </div>
          ))}
        </Win>

        <Win title="event_odds">
          <div className="grid gap-4 p-[22px] text-[17px] leading-[1.55]">
            <p>
              <b>&ldquo;1 in 214&rdquo;</b> is the chance that a team of 90th-percentile hackers would take first against the exact
              field that showed up. Bigger fields and stronger entrants make it longer.
            </p>
            <p>
              Events are ranked mostly on how many elite hackers (the global top 5%) entered, and partly on those odds. Odds alone
              over-rate huge beginner jams whose regulars only ever play each other.
            </p>
          </div>
        </Win>

        <MathNote title="The rating model">
          <p>
            Each hacker has a skill estimate <b>s</b>, starting at 0, and an uncertainty, starting at 1. For each event we find
            the bar for each prize level (overall, track, any prize) that makes the expected number of teams above it equal
            the number that got there. A stronger field, or fewer prizes, means a higher bar.
          </p>
          <p>
            Each result then moves <b>s</b> by how surprising it was, using a normal model of how much a team&apos;s
            performance varies. Uncertainty shrinks with every event, so early results move a rating more than later ones.
          </p>
          <p>
            A team is rated as the average of its members, and credit is divided by the square root of the team&apos;s size.
            Private or deleted members count as unrated. Events under 50 teams are weighted by <code>(teams / 50)^0.75</code>,
            and each extra placing prize adds a quarter to a half more gain, up to double.
          </p>
          <p>
            The displayed rating is <code>1000 + 250 × max(0, s)</code>. Order uses the exact value of <b>s</b>, so people who both
            show 1,000 can still have different ranks.
          </p>
        </MathNote>

        <MathNote title="Event difficulty">
          <p>
            Win odds use a second model, <b>OpenSkill&apos;s Plackett-Luce</b>, which replays every event from scratch. Every entrant is
            judged by their final skill minus one uncertainty, so first-timers count as unproven rather than as wildcards. The
            odds are computed by numerical integration over the field, with each team&apos;s performance varying
            by OpenSkill&apos;s β (25/6), the same noise the ratings assume. Event rating = 70% z(log(1 + elite)) + 30% z(log win odds). A series&apos; rating is the mean of its
            editions&apos; z-scores, shrunk by n/(n + 1).
          </p>
          <p>
            Judging agreement is the rank correlation between pre-event team strength and the final placing. It&apos;s context on
            event pages, not part of any rating.
          </p>
        </MathNote>

        <MathNote title="Crews and schools">
          <p>
            A crew is two or more people who were on the same team at two or more events. Crew score = (placements + 1)/(events
            + 4) + 0.5 × overperformance × events/(events + 3), where overperformance is how far the team finished above what its
            ratings predicted. A school&apos;s rating averages its top 10 hackers who were active that season together with five
            new-hacker scores (1,000), so a school appears from its first rated hacker but one big win can&apos;t top the board: one
            1,500 hacker scores about 1,083, five 1,300 hackers score 1,150. Schools come only from hackers who claimed their
            profile.
          </p>
        </MathNote>

        <Win title="how_we_checked" meta="against two simpler scores">
          <p className="p-3.5 text-[15px] text-muted">
            We compared the rating with the one it replaced in December 2026 and with a plain placement rate, which is wins
            divided by events with a little smoothing. The first three rows are simulations with a hidden true skill. The
            last is real: going into an event, how often was a team that placed rated higher than one that didn&apos;t? Chance
            is 50%.
          </p>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison of rating methods">
            <table className="w-full min-w-[520px] border-collapse text-[14px]">
              <thead>
                <tr className="sys text-left text-[11px] text-muted [&>th]:border-y [&>th]:border-line [&>th]:px-3.5 [&>th]:py-2 [&>th]:font-medium">
                  <th scope="col">test</th>
                  <th scope="col" className="text-right">this rating</th>
                  <th scope="col" className="text-right">placement rate</th>
                  <th scope="col" className="text-right">old rating</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((c) => (
                  <tr key={c.test} className="border-b border-line">
                    <th scope="row" className="px-3.5 py-2.5 text-left font-normal">{c.test}</th>
                    <td className="sys px-3.5 py-2.5 text-right font-semibold">{c.published}</td>
                    <td className="sys px-3.5 py-2.5 text-right text-muted">{c.rate}</td>
                    <td className="sys px-3.5 py-2.5 text-right text-muted">{c.replaced}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="p-3.5 text-[15px]">
            <b>Where it&apos;s weak.</b> Most people have one or two events, and nothing can rank them precisely. On real events
            the gain over simpler scores is small, because judging is noisy and teams change. For hackers with five or more events, the placement rate did
            slightly better there (63% against 62%), on a small sample. Prize names on Devpost
            don&apos;t always say how hard a prize was to win. Treat close ratings as a tie.
          </p>
        </Win>

        <Win title="trust">
          <div className="grid gap-3 p-[22px]">
            <p>
              Profiles are made only from what you already published on Devpost: your username, display name, projects and prizes.
              We never collect emails, photos or LinkedIn profiles. A photo or link appears only if you add it after claiming. Every page links back to Devpost.
            </p>
            <p>
              Something wrong? Every profile has a <b>Something wrong?</b> button. Want off HackLadder?{" "}
              <Link href="/remove" className="underline">
                Remove yourself
              </Link>{" "}
              with no account and no questions. The{" "}
              <Link href="/privacy" className="underline">
                privacy notice
              </Link>{" "}
              says what we keep. Your results still count for the people you competed against, shown as
              &ldquo;Hidden hacker&rdquo;.
            </p>
          </div>
        </Win>
      </div>
    </>
  );
}

function MathNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group overflow-hidden rounded-win border border-line bg-win shadow-win">
      <summary className="sys flex h-[34px] cursor-pointer list-none items-center gap-2.5 bg-chrome px-3 group-open:border-b group-open:border-line">
        <span aria-hidden="true">{"▸"}</span>
        <span>math: {title.toLowerCase()}</span>
        <span className="ml-auto text-muted group-open:hidden">expand</span>
      </summary>
      <div className="grid gap-3 p-[22px] text-[16px] leading-[1.55]">{children}</div>
    </details>
  );
}
