import { defineConfig, devices } from "@playwright/test";

const BACKEND = "http://127.0.0.1:54329";
const SITE = "http://localhost:3210";

const env = {
  NEXT_PUBLIC_SUPABASE_URL: BACKEND,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "fake-anon-key",
  NEXT_PUBLIC_SITE_URL: SITE,
  REVALIDATE_SECRET: "fake-secret",
};

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: { baseURL: SITE, reducedMotion: "reduce", trace: "retain-on-failure" } as never,
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"], colorScheme: "dark" } },
  ],
  webServer: [
    { command: "node e2e/fake-backend.mjs", url: `${BACKEND}/testing/state`, reuseExistingServer: false },
    { command: "pnpm build && pnpm start -p 3210", url: SITE, env, timeout: 300_000, reuseExistingServer: false },
  ],
});
