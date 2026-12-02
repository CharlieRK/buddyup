import { expect, test } from "@playwright/test";

// #46 TopNav on the signed-in pages, desktop and mobile web (the `desktop` and `mobile` projects).
//
// STATUS: needs a signed-in user, so it only runs with E2E_DATABASE=1 and is otherwise reported as
// SKIPPED, never as passed.

const NEEDS_DATABASE = "Needs the database (issue #1). Set E2E_DATABASE=1 once migrations exist.";

test.describe("top nav (#46)", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    const email = `e2e-nav-${Date.now()}-${Math.floor(Math.random() * 1e6)}@northeastern.edu`;
    await page.goto("/signup");
    await page.getByLabel("Name").fill("E2E Navigator");
    await page.getByLabel("School email").fill(email);
    await page.getByLabel("Password").fill("correct horse battery");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/profile$/);
  });

  test("shows the nav on Explore and moves between pages (#46 AC1, AC2)", async ({ page }) => {
    await page.goto("/explore");
    const banner = page.getByRole("banner");
    const nav = banner.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "Explore" })).toHaveAttribute("aria-current", "page");
    await expect(banner.getByRole("link", { name: "Your profile" })).toHaveText("EN");

    await banner.getByRole("link", { name: "Create activity" }).click();
    await expect(page).toHaveURL(/\/activities\/new$/);
    await expect(nav.getByRole("link", { name: "Explore" })).not.toHaveAttribute("aria-current");

    await banner.getByRole("link", { name: "BuddyUp" }).click();
    await expect(page).toHaveURL(/\/explore$/);
  });

  test("fits the screen with 44px targets and stays at the top (#46 AC3, AC4)", async ({ page }) => {
    await page.goto("/explore");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);

    for (const link of await page.getByRole("banner").getByRole("link").all()) {
      const box = await link.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    await page.mouse.wheel(0, 2000);
    await expect
      .poll(async () => (await page.getByRole("banner").boundingBox())?.y)
      .toBe(0);
  });
});
