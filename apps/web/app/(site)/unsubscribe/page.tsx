import type { Metadata } from "next";
import { Suspense } from "react";

import { SectionHead, Win } from "@/components/os/window";
import { Button, buttonClass } from "@/components/site/bits";

import { unsubscribe } from "./actions";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

export default function UnsubscribePage(props: PageProps<"/unsubscribe">) {
  return (
    <>
      <SectionHead as="h1" title="Unsubscribe" />
      <div className="max-w-[640px]">
        <Win title="emails.app">
          <Suspense fallback={null}>
            <Step searchParams={props.searchParams} />
          </Suspense>
        </Win>
      </div>
    </>
  );
}

async function Step({ searchParams }: Pick<PageProps<"/unsubscribe">, "searchParams">) {
  const { t, done } = await searchParams;
  if (done === "1") return <p className="p-[22px]">Done. HackLadder won&apos;t email you results again.</p>;
  if (done === "0" || typeof t !== "string") {
    return (
      <div className="grid gap-4 p-[22px]">
        <p>That link isn&apos;t valid. You can turn emails off on your profile page.</p>
        <div>
          <Button href="/me">Open your profile</Button>
        </div>
      </div>
    );
  }
  return (
    <form action={unsubscribe} className="grid gap-4 p-[22px]">
      <input type="hidden" name="t" value={t} />
      <p>Stop all result emails from HackLadder?</p>
      <div>
        <button type="submit" className={buttonClass}>
          Unsubscribe
        </button>
      </div>
    </form>
  );
}
