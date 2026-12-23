import type { APIRequestContext, BrowserContext } from "@playwright/test";

const BACKEND = "http://127.0.0.1:54329/testing";
const SITE = "http://localhost:3210";
const HOURS_8 = 8 * 3600;

type State = { claimed: string | null; hidden: string[]; corrections: { kind: string; payload: Record<string, string> }[]; counts: Record<string, number> };

export const backend = {
  async state(request: APIRequestContext): Promise<State> {
    return (await request.get(`${BACKEND}/state`)).json();
  },
  async reset(request: APIRequestContext) {
    await request.get(`${BACKEND}/reset`);
    await request.post(`${SITE}/api/revalidate`, { headers: { authorization: "Bearer fake-secret" } });
  },
  async putCodeInBio(request: APIRequestContext) {
    await request.get(`${BACKEND}/bio-has-code`);
  },
};

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

export async function signIn(context: BrowserContext) {
  const expires = Math.floor(Date.now() / 1000) + HOURS_8;
  const user = { id: "00000000-0000-4000-8000-0000000000aa", email: "fake@example.com", role: "authenticated", aud: "authenticated" };
  const token = [{ alg: "HS256", typ: "JWT" }, { sub: user.id, email: user.email, role: user.role, aud: user.aud, exp: expires }, { fake: true }].map(encode).join(".");
  const session = { access_token: token, refresh_token: "fake", token_type: "bearer", expires_in: HOURS_8, expires_at: expires, user };
  await context.addCookies([{ name: "sb-127-auth-token", value: `base64-${encode(session)}`, url: SITE }]);
}
