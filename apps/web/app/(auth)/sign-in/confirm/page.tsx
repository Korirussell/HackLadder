import type { Metadata } from "next";
import { Suspense } from "react";

import { SectionHead, Win } from "@/components/os/window";
import { normalizeTokenHash } from "@/lib/otp";
import { safeNext } from "@/lib/safe-next";

import { confirmEmailLink } from "../../actions";

export const metadata: Metadata = { title: "Finish signing in", robots: { index: false } };

/**
 * Where the sign-in email's link lands. Opening it signs nobody in: school mail scanners
 * (Microsoft Safe Links) open every link to check it, which used up one-time links before the
 * student clicked (§15 2026-12-09). Pressing the button verifies the token hash.
 */
export default function ConfirmPage({ searchParams }: PageProps<"/sign-in/confirm">) {
  return (
    <>
      <SectionHead as="h1" title="Sign in">
        One more click.
      </SectionHead>
      <div className="max-w-[640px]">
        <Win title="sign_in.app">
          <Suspense fallback={null}>
            <Confirm searchParams={searchParams} />
          </Suspense>
        </Win>
      </div>
    </>
  );
}

async function Confirm({ searchParams }: Pick<PageProps<"/sign-in/confirm">, "searchParams">) {
  const { token_hash, next } = await searchParams;
  const tokenHash = normalizeTokenHash(typeof token_hash === "string" ? token_hash : undefined);
  const dest = safeNext(typeof next === "string" ? next : undefined, "/");

  if (!tokenHash) {
    return (
      <p role="alert" className="max-w-[44ch] p-[22px]">
        This link is missing its sign-in token. Send yourself a new sign-in email from the{" "}
        <a href={`/sign-in?next=${encodeURIComponent(dest)}`} className="underline">
          sign-in page
        </a>
        .
      </p>
    );
  }
  return (
    <form action={confirmEmailLink} className="p-[22px]">
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="next" value={dest} />
      <button
        type="submit"
        autoFocus
        className="rounded-button bg-ink px-5 py-[12px] text-[16px] font-bold text-bg"
      >
        Finish signing in
      </button>
    </form>
  );
}
