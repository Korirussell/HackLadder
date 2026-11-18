import { describe, expect, it, vi } from "vitest";

import { staticSlugs } from "@/lib/static-params";

describe("staticSlugs", () => {
  it("prerenders the slugs it loads", async () => {
    expect(await staticSlugs(async () => ["a", "b"])).toEqual([{ slug: "a" }, { slug: "b" }]);
  });

  it("falls back to the 404 placeholder when there are none", async () => {
    expect(await staticSlugs(async () => [])).toEqual([{ slug: "_" }]);
  });

  it("never fails the build when the database times out", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(
      await staticSlugs(async () => {
        throw new Error("ladder: canceling statement due to statement timeout");
      }),
    ).toEqual([{ slug: "_" }]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
