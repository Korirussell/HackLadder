import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { SectionHead, Win } from "@/components/os/window";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What HackLadder keeps about you, where it comes from, how long, and how to leave.",
  alternates: { canonical: "/privacy" },
};

const KEPT = [
  { what: "Devpost results: username, display name, projects, teammates and prizes", why: "To rate hackers and events", long: "Until you remove yourself" },
  { what: "Your email, if you sign in", why: "To sign you in and, if you ask, send results", long: "Until you ask us to delete your account" },
  { what: "What you add after claiming: photo, bio, links, school, theme", why: "To show on your profile", long: "Until you change or remove it" },
  { what: "Corrections you send", why: "To fix mistakes", long: "As long as the fix applies" },
  { what: "A scrambled daily code made from your network address, when you add or hide a profile", why: "To limit abuse", long: "24 hours after your request, erased at the next one" },
  { what: "Daily totals of searches, profile views and shares", why: "To see if the site is useful", long: "Indefinitely, since they contain nothing about you" },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="text-[24px] font-extrabold tracking-[-0.04em]">{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <>
      <SectionHead as="h1" title="Privacy">
        What we keep about you, and how to leave.
      </SectionHead>
      <div className="max-w-[880px]">
        <Win title="privacy.txt" meta="draft" status={["draft, December 2026: not yet reviewed by a lawyer"]}>
          <div className="grid gap-8 p-[22px] text-[17px] leading-[1.55]">
            <Section title="You may be here without signing up">
              <p>
                HackLadder makes profiles from hackathon results that are public on Devpost. If you entered an event we rate, you
                probably have one. You can{" "}
                <Link href="/remove" className="underline">
                  hide it right now
                </Link>
                , with no account.
              </p>
            </Section>
            <Section title="What we keep">
              <ul className="border-t border-line">
                {KEPT.map((k) => (
                  <li key={k.what} className="grid gap-x-6 gap-y-1 border-b border-line py-3 text-[15px] min-[720px]:grid-cols-[1.2fr_1fr]">
                    <b className="font-semibold">{k.what}</b>
                    <span className="text-muted">
                      {k.why}. How long: {k.long.charAt(0).toLowerCase() + k.long.slice(1)}.
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
            <Section title="What we don&apos;t do">
              <p>
                We don&apos;t sell data, run ads, read LinkedIn, collect photos from anywhere, or guess your school. We leave out
                high-school events and people who only entered those.
              </p>
            </Section>
            <Section title="Who else sees it">
              <p>
                Profiles are public. Supabase stores the data and Vercel runs the site. Vercel also counts page views without cookies.
                If email or error reports are on, Resend delivers the email and Sentry receives errors with no account details.
              </p>
            </Section>
            <Section title="How to leave">
              <p>
                <Link href="/remove" className="underline">
                  Remove me
                </Link>{" "}
                hides your profile everywhere at once. Your results still count for the people you competed against, shown as
                &ldquo;Hidden hacker&rdquo;. If you signed in, your profile page can hide it too.
              </p>
            </Section>
          </div>
        </Win>
      </div>
    </>
  );
}
