/**
 * Sign-in emails carry a one-time code and a link with a token hash (§15 2026-12-09). Both are
 * checked with verifyOtp, which needs no PKCE cookie, so they work in any browser.
 */

/** The typed code with spaces and dashes removed, or null if it can't be one (6–10 digits). */
export function normalizeCode(raw: string | null | undefined): string | null {
  const code = String(raw ?? "").replace(/[\s-]/g, "");
  return /^\d{6,10}$/.test(code) ? code : null;
}

/** A token hash from the email link: hex, and long enough to not be a typo. */
export function normalizeTokenHash(raw: string | null | undefined): string | null {
  const hash = String(raw ?? "").trim();
  return /^[0-9a-f]{20,128}$/i.test(hash) ? hash : null;
}
