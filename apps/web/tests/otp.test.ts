import { describe, expect, it } from "vitest";

import { normalizeCode, normalizeTokenHash } from "@/lib/otp";

describe("normalizeCode", () => {
  it.each([
    ["123456", "123456"],
    [" 123 456 ", "123456"],
    ["123-456", "123456"],
    ["12345678", "12345678"],
    ["12345", null],
    ["12345678901", null],
    ["12a456", null],
    ["", null],
    [null, null],
  ])("%s -> %s", (raw, expected) => {
    expect(normalizeCode(raw)).toBe(expected);
  });
});

describe("normalizeTokenHash", () => {
  it("accepts a hex hash", () => {
    expect(normalizeTokenHash(" 5f2b8c0e9a1d4b7c6e3f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f ")).toBe(
      "5f2b8c0e9a1d4b7c6e3f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f",
    );
  });
  it.each(["", "abc", "not-a-hash-at-all-zzzzzzzzzzzz", null])("rejects %s", (raw) => {
    expect(normalizeTokenHash(raw)).toBeNull();
  });
});
