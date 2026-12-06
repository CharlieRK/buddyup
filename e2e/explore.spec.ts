import { expect, test, type Page } from "@playwright/test";

// US-05 Explore feed, desktop and mobile web (the `desktop` and `mobile` projects).
//
// STATUS: the signed-out redirect needs no database (the proxy checks the session cookie). The feed
// scenarios need a signed-in user and real activities, so they only run with E2E_DATABASE=1 and are
// otherwise reported as SKIPPED, never as passed. Each test creates its own activity with a unique
// title and only asserts on that one, so other rows in the database don't matter.

const NEEDS_DATABASE = "Needs the database (issue #1). Set E2E_DATABASE=1 once migrations exist.";

async function signUp(page: Page) {
  const email = `e2e-explore-${Date.now()}-${Math.floor(Math.random() * 1e6)}@northeastern.edu`;
  await page.goto("/signup");
  await page.getByLabel("Name").fill("E2E Explorer");
  await page.getByLabel("School email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/profile$/);
}

async function createActivity(page: Page, title: string, category: string, hoursFromNow: number) {
  const res = await page.request.post("/api/v1/activities", {
    data: {
      title,
      category,
      startTime: new Date(Date.now() + hoursFromNow * 3600_000).toISOString(),
      location: "Marino Center",
      capacity: 4,
    },
  });
  expect(res.status()).toBe(201);
}

test.describe("route protection (US-05)", () => {
  test("redirects a signed-out visit to /login and keeps the filters", async ({ page }) => {
    await page.goto("/explore?category=FOOD");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fexplore%3Fcategory%3DFOOD$/);
  });
});

test.describe("explore feed (US-05)", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    await signUp(page);
  });

  test("shows a new upcoming activity as a card with its details (US-05 AC1, AC2)", async ({ page }) => {
    const title = `E2E basketball ${Date.now()}`;
    await createActivity(page, title, "SPORTS", 48);
    await page.goto("/explore");

    const card = page.getByRole("link", { name: new RegExp(title) });
    await expect(card).toBeVisible();
    await expect(card).toContainText("Sports");
    await expect(card).toContainText("Marino Center");
    await expect(card).toContainText("Hosting");
    await expect(card).toContainText("3 spots left");
    await expect(card.getByRole("img", { name: "1 of 4 spots taken" })).toBeVisible();
  });

  test("filters by category and date (US-05 AC3)", async ({ page }) => {
    const title = `E2E ramen ${Date.now()}`;
    await createActivity(page, title, "FOOD", 30 * 24); // 30 days out: not today, not this week
    await page.goto("/explore");

    await page.getByRole("navigation", { name: "Category" }).getByRole("link", { name: "Food" }).click();
    await expect(page).toHaveURL(/category=FOOD/);
    await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();

    await page.getByRole("navigation", { name: "Category" }).getByRole("link", { name: "Study" }).click();
    await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);

    await page.goto("/explore?category=FOOD&date=week");
    await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);
  });

  test("fits the viewport with touch-sized filters and cards (US-05 AC2, AC3)", async ({ page }) => {
    await createActivity(page, `E2E layout ${Date.now()}`, "OUTDOORS", 24);
    await page.goto("/explore");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    for (const link of await page.getByRole("navigation", { name: "When" }).getByRole("link").all()) {
      const box = await link.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  });
});
