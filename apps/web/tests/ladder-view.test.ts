import { describe, expect, it } from "vitest";

import { DESKTOP, MENU, withSchools } from "@/components/os/nav";
import { activeYears, isFiltered, ladderHref, readLadderView } from "@/lib/ladder-view";

const YEARS = activeYears(new Date("2026-12-23T00:00:00Z"));

describe("ladder filters", () => {
  it("reads only what it knows", () => {
    expect(readLadderView({ page: "3", established: "1", year: "2025", school: "mit", find: "@Jane-Doe" }, YEARS)).toEqual({
      page: 3,
      school: "mit",
      established: true,
      year: 2025,
      find: "Jane-Doe",
      me: null,
    });
    expect(readLadderView({ year: "1999", established: "yes", page: "-2", find: "not a name" }, YEARS)).toMatchObject({
      page: 1,
      established: false,
      year: null,
      find: null,
    });
  });

  it("keeps filters while paging, and leaves the plain ladder plain", () => {
    const view = readLadderView({ established: "1", year: "2026" }, YEARS);
    expect(isFiltered(view)).toBe(true);
    expect(ladderHref({ ...view, page: 2 })).toBe("/hackers?established=1&year=2026&page=2");
    expect(ladderHref({ page: 1 })).toBe("/hackers");
    expect(ladderHref({ page: 4, me: "jane" })).toBe("/hackers?page=4&me=jane");
  });

  it("leaves schools out of the menus until the board is worth showing", () => {
    expect(withSchools(MENU, false).map((m) => m.label)).not.toContain("Schools");
    expect(withSchools(DESKTOP, true).map((m) => m.label)).toContain("schools");
  });
});
