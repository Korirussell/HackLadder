import { asUsername } from "./add";
import { pageParam } from "./format";

export type LadderView = {
  page: number;
  school: string | null;
  established: boolean;
  year: number | null;
  find: string | null;
  me: string | null;
};

type Params = Record<string, string | string[] | undefined>;

export function activeYears(now: Date): number[] {
  return [now.getUTCFullYear(), now.getUTCFullYear() - 1];
}

export function readLadderView(params: Params, years: number[]): LadderView {
  const text = (key: string) => (typeof params[key] === "string" && params[key] ? params[key] : null);
  return {
    page: pageParam(params.page),
    school: text("school"),
    established: params.established === "1",
    year: years.find((y) => String(y) === params.year) ?? null,
    find: asUsername(text("find")),
    me: text("me"),
  };
}

export function ladderHref(view: Partial<LadderView>): string {
  const query = new URLSearchParams();
  if (view.school) query.set("school", view.school);
  if (view.established) query.set("established", "1");
  if (view.year) query.set("year", String(view.year));
  if (view.page && view.page > 1) query.set("page", String(view.page));
  if (view.me) query.set("me", view.me);
  return query.size ? `/hackers?${query}` : "/hackers";
}

export function isFiltered(view: LadderView): boolean {
  return Boolean(view.school || view.established || view.year);
}
