"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { buttonClass, fieldClass } from "@/components/site/bits";

import { type CorrectionState, sendCorrection } from "./actions";
import { CORRECTION_KINDS } from "./kinds";

type Entry = { event: string; project: string; label: string };

export function CorrectionForm({ person, entries }: { person: string; entries: Entry[] }) {
  const [state, action, pending] = useActionState<CorrectionState, FormData>(sendCorrection, { status: "idle" });
  const [kind, setKind] = useState("");
  if (state.status === "sent") {
    return (
      <div className="grid gap-4 p-[22px]" role="status">
        <p className="text-sub">{state.message}</p>
        <Link href={`/h/${person}`} className="underline">
          Back to the profile
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4 p-[22px]">
      <input type="hidden" name="person" value={person} />
      <label className="grid gap-1.5">
        <span className="font-semibold">What&apos;s wrong</span>
        <select name="kind" required value={kind} onChange={(e) => setKind(e.target.value)} className={fieldClass}>
          <option value="" disabled>
            Pick one
          </option>
          {CORRECTION_KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      {kind === "add_to_project" ? (
        <label className="grid gap-1.5">
          <span className="font-semibold">Devpost project link</span>
          <input name="project" placeholder="devpost.com/software/project-name" inputMode="url" className={fieldClass} />
        </label>
      ) : (
        entries.length > 0 && (
          <label className="grid gap-1.5">
            <span className="font-semibold">Which project (if it&apos;s about one)</span>
            <select name="entry" defaultValue="" className={fieldClass}>
              <option value="">Not about one project</option>
              {entries.map((e) => (
                <option key={`${e.event}/${e.project}`} value={`${e.event}/${e.project}`}>
                  {e.label}
                </option>
              ))}
            </select>
          </label>
        )
      )}
      <label className="grid gap-1.5">
        <span className="font-semibold">Details</span>
        <textarea
          name="details"
          required
          rows={5}
          placeholder="What's wrong, and what's right? Links to the Devpost project help."
          className={fieldClass}
        />
      </label>
      {state.status === "error" && <p role="alert">{state.message}</p>}
      <div>
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Sending" : "Send correction"}
        </button>
      </div>
    </form>
  );
}
