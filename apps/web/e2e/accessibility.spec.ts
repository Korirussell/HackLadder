import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { backend, signIn } from "./helpers";

const PAGES = [
  "/", "/hackers", "/h/fake-ana", "/h/fake-cy", "/events", "/events?view=series", "/e/fake-hacks-1", "/e/fake-hacks-1/recap",
  "/series/fake-hacks", "/crews", "/schools", "/upcoming", "/how-ratings-work", "/search?q=fake", "/claim", "/sign-in", "/add",
  "/remove", "/privacy", "/compare", "/compare/fake-ana/fake-bo", "/unsubscribe?t=x", "/bot",
]; // prettier-ignore

const SIGNED_IN = ["/claim", "/me", "/corrections/new?person=fake-ana"];

test.beforeAll(({ request }) => backend.reset(request));

for (const path of PAGES) {
  test(`${path} has no accessibility violations`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

for (const path of SIGNED_IN) {
  test(`${path} has no accessibility violations when signed in`, async ({ page, context }) => {
    await signIn(context);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
