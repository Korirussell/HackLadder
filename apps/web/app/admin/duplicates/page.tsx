import Link from "next/link";
import { Suspense } from "react";

import { reviewDuplicate } from "@/app/admin/actions";
import { ActionForm } from "@/components/admin/action-form";
import { Loading, PageHead } from "@/components/admin/page-head";
import { requireAdmin } from "@/lib/admin";
import { num, plural } from "@/lib/format";

type Reasons = { shared_teammates?: number; same_project?: boolean };

export default function DuplicatesAdmin() {
  return (
    <>
      <PageHead title="Duplicates">
        Accounts with the same name that also share a teammate or a project. A name alone never puts someone here, and nothing merges
        until you say so.
      </PageHead>
      <Suspense fallback={<Loading />}>
        <Queue />
      </Suspense>
    </>
  );
}

function why(r: Reasons): string {
  return [
    "same name",
    r.shared_teammates ? plural(r.shared_teammates, "shared teammate") : null,
    r.same_project ? "both listed on one project" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

async function Queue() {
  const { supabase } = await requireAdmin("/admin/duplicates");
  const { data: pairs, error } = await supabase.rpc("duplicate_queue", { p_limit: 50 });
  if (error) throw new Error(`duplicates: ${error.message}`);
  if (!pairs?.length) return <p className="py-10 text-muted">No likely duplicates.</p>;
  return (
    <div>
      <p className="text-[15px] text-muted">{num(pairs[0].waiting)} waiting, strongest first</p>
      {pairs.map((p) => (
        <article key={`${p.account_a}-${p.account_b}`} className="grid gap-3 border-b border-line py-5 min-[900px]:grid-cols-[1fr_auto]">
          <div>
            <h2 className="text-[20px] font-bold">{p.name}</h2>
            <p className="text-[15px]">
              {(
                [
                  [p.slug_a, p.username_a, p.events_a],
                  [p.slug_b, p.username_b, p.events_b],
                ] as const
              ).map(([slug, username, events], i) => (
                <span key={slug}>
                  {i > 0 && " and "}
                  <Link href={`/h/${slug}`} className="underline">
                    {username}
                  </Link>{" "}
                  ({plural(events, "event")})
                </span>
              ))}
            </p>
            <p className="text-[15px] text-muted">{why((p.reasons ?? {}) as Reasons)}</p>
          </div>
          <ActionForm action={reviewDuplicate} submitLabel="Save">
            <input type="hidden" name="a" value={p.account_a} />
            <input type="hidden" name="b" value={p.account_b} />
            <div className="flex gap-4">
              <label className="flex items-center gap-2">
                <input type="radio" name="decision" value="same" required /> same person
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="decision" value="different" /> different people
              </label>
            </div>
          </ActionForm>
        </article>
      ))}
    </div>
  );
}
