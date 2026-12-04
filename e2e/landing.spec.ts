import { expect, test } from "@playwright/test";

// #54 landing page, desktop and mobile web (the `desktop` and `mobile` projects). Signed out only:
// the signed-in redirect needs the database and is covered by SignedInRedirect.test.tsx.

test.describe("landing page (#54)", () => {
  test("loads with one h1 and the three steps", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Got a plan? Find people to do it with.");
    await expect(page.getByRole("heading", { level: 3 })).toHaveCount(3);
  });

  test("the header's Log in reaches the log in page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("banner").getByRole("link", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("the hero's main button reaches the sign up page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Sign up with school email" }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("has no horizontal scroll at 360px", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
