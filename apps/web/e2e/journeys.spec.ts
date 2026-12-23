import { expect, test } from "@playwright/test";

import { backend, signIn } from "./helpers";

test.beforeEach(({ request }) => backend.reset(request));

test("search finds a hacker and opens their profile", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: /search/i }).fill("fake an");
  await page.getByRole("option", { name: /Fake Ana/ }).click();
  await expect(page).toHaveURL("/h/fake-ana");
  await expect(page.getByRole("heading", { level: 1, name: "Fake Ana" })).toBeVisible();
  await expect(page.getByText("Is this you?")).toBeVisible();
});

test("claiming works once the code is in the Devpost bio", async ({ page, context, request }) => {
  await signIn(context);
  await page.goto("/h/fake-ana");
  await page.getByRole("main").getByRole("link", { name: /claim/i }).first().click();
  await expect(page).toHaveURL("/claim?u=fake-ana");
  await page.getByRole("button", { name: "Get my code" }).click();
  await expect(page.getByText("hl-FAKE-01")).toBeVisible();
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "isn't in that Devpost bio yet" })).toBeVisible();
  await backend.putCodeInBio(request);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText("It's yours.")).toBeVisible();
  await page.getByRole("link", { name: "See your profile" }).click();
  await expect(page.getByText("✓ claimed")).toBeVisible();
  await expect(page.getByText("Is this you?")).toBeHidden();
});

test("an unknown username in the claim form leads to Add yourself", async ({ page, context }) => {
  await signIn(context);
  await page.goto("/claim?u=nobody-here");
  await page.getByRole("button", { name: "Get my code" }).click();
  await page.getByRole("link", { name: "Add yourself" }).click();
  await expect(page.getByRole("textbox", { name: /Devpost username/ })).toHaveValue("nobody-here");
});

test("sharing copies a link, or uses the phone's share sheet", async ({ page, context, isMobile }) => {
  if (isMobile) {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: async (data: ShareData) => void (document.title = `shared ${data.url}`) });
    });
  } else {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  }
  await page.goto("/h/fake-ana");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  if (isMobile) {
    await expect(page).toHaveTitle(/shared .*\/h\/fake-ana$/);
    return;
  }
  await expect(page.getByRole("dialog")).toContainText("Won Fake Hacks 1");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/h\/fake-ana$/);
});

test("remove me hides the profile at once and a code makes it permanent", async ({ page, request }) => {
  await page.goto("/remove");
  await page.getByRole("textbox", { name: "Your Devpost username" }).fill("fake-bo");
  await page.getByRole("button", { name: "Hide my profile" }).click();
  await expect(page.getByText("Your profile is hidden.")).toBeVisible();
  expect((await backend.state(request)).hidden).toEqual(["fake-bo"]);
  await backend.putCodeInBio(request);
  await page.getByRole("button", { name: "Get my code" }).click();
  await page.getByRole("button", { name: "Verify and remove" }).click();
  await expect(page.getByText("hidden everywhere on HackLadder")).toBeVisible();
  await page.goto("/h/fake-bo");
  await expect(page.getByRole("heading", { name: "Fake Bo" })).toHaveCount(0);
});

test("a correction names the project it is about", async ({ page, context, request }) => {
  await signIn(context);
  await page.goto("/h/fake-ana");
  await page.getByRole("link", { name: "Something wrong?" }).click();
  await page.getByRole("combobox", { name: "What's wrong" }).selectOption("fix_placement");
  await page.getByRole("combobox", { name: /Which project/ }).selectOption("fake-hacks-2/fake-project-2");
  await page.getByRole("textbox", { name: "Details" }).fill("This one won the hardware track.");
  await page.getByRole("button", { name: "Send correction" }).click();
  await expect(page.getByText("Sent. An admin reviews")).toBeVisible();
  const [sent] = (await backend.state(request)).corrections;
  expect(sent).toMatchObject({ kind: "fix_placement", payload: { event: "fake-hacks-2", project: "fake-project-2" } });
});

test("someone who never placed sees their record, not a loss", async ({ page }) => {
  await page.goto("/h/fake-cy");
  await expect(page.getByText("hackathon entered")).toBeVisible();
  await expect(page.getByText(/−\d/)).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("the ladder jumps to a hacker and filters to established ones", async ({ page }) => {
  await page.goto("/hackers");
  await page.getByRole("textbox", { name: "Devpost username" }).fill("fake-bo");
  await page.getByRole("button", { name: "find" }).click();
  await expect(page).toHaveURL(/me=fake-bo/);
  await expect(page.locator("#h-fake-bo")).toBeInViewport();
  await page.goto("/hackers?established=1");
  await expect(page.locator("#h-fake-ana")).toBeVisible();
  await expect(page.locator("#h-fake-cy")).toHaveCount(0);
});
