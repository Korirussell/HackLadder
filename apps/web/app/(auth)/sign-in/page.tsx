import type { Metadata } from "next";
import { Suspense } from "react";

import { SectionHead, Win } from "@/components/os/window";
import { altButtonClass } from "@/components/site/bits";
import { GITHUB_SIGN_IN } from "@/lib/github-sign-in";
import { safeNext } from "@/lib/safe-next";

import { continueWithGitHub } from "../actions";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <>
      <SectionHead as="h1" title="Sign in">
        We&apos;ll email you a code and a link. No password.
      </SectionHead>
      <div className="max-w-[640px]">
        <Win title="sign_in.app">
          <Suspense fallback={null}>
            <Form searchParams={searchParams} />
          </Suspense>
        </Win>
      </div>
    </>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const { next, error } = await searchParams;
  return (
    <div className="p-[22px]">
      {error === "link" && (
        <p role="alert" className="mb-4 max-w-[44ch]">
          That sign-in link expired or was already used. Send yourself a new one.
        </p>
      )}
      {error === "github" && (
        <p role="alert" className="mb-4 max-w-[44ch]">
          GitHub sign-in didn&apos;t start. Use your email instead.
        </p>
      )}
      <SignInForm next={safeNext(typeof next === "string" ? next : undefined, "/")} />
      {GITHUB_SIGN_IN && (
        <form action={continueWithGitHub} className="mt-5 border-t border-line pt-5">
          <input type="hidden" name="next" value={safeNext(typeof next === "string" ? next : undefined, "/")} />
          <button type="submit" className={altButtonClass}>
            Continue with GitHub
          </button>
        </form>
      )}
    </div>
  );
}
