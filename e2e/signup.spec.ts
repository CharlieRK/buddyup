import { expect, test } from "@playwright/test";

// US-01 sign-up, desktop and mobile web (the config runs every test in both projects).
//
// STATUS: the happy-path test needs a real database (issue #1: db.ts + migrations) and a real
// AUTH_SECRET, so it only runs when E2E_DATABASE=1 is set. Without it, it is reported as
// SKIPPED, never as passed. It has NOT been run yet. The validation test needs no database.

test.describe("sign-up (US-01)", () => {
  test("shows a clear error for a non-Northeastern email (US-01 AC2)", async ({ page }) => {
    await page.goto("/signup");
    await expect(page.getByRole("heading", { level: 1, name: "Create your account" })).toBeVisible();

    await page.getByLabel("Name").fill("Sam Student");
    await page.getByLabel("School email").fill("sam@gmail.com");
    await page.getByLabel("Password").fill("correct horse battery");
    await page.getByRole("button", { name: "Create account" }).click();

    // Scoped to the form: Next also renders a hidden role="alert" route announcer.
    await expect(page.locator("form").getByRole("alert")).toContainText(
      "Use your @northeastern.edu email address.",
    );
    await expect(page).toHaveURL(/\/signup$/);
  });

  test("creates an account, signs in and lands on profile setup (US-01 AC1, AC3, AC5)", async ({
    page,
  }) => {
    test.skip(
      process.env.E2E_DATABASE !== "1",
      "Needs the database (issue #1). Set E2E_DATABASE=1 once migrations exist.",
    );

    const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@northeastern.edu`;
    await page.goto("/signup");
    await page.getByLabel("Name").fill("E2E Student");
    await page.getByLabel("School email").fill(email);
    await page.getByLabel("Password").fill("correct horse battery");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page).toHaveURL(/\/profile$/);
  });

  test("rejects a duplicate email under the email field (US-01 AC4)", async ({ page }) => {
    test.skip(
      process.env.E2E_DATABASE !== "1",
      "Needs the database (issue #1). Set E2E_DATABASE=1 once migrations exist.",
    );

    const email = `e2e-dup-${Date.now()}-${Math.floor(Math.random() * 1e6)}@northeastern.edu`;
    for (const attempt of [1, 2]) {
      await page.goto("/signup");
      await page.getByLabel("Name").fill("E2E Student");
      await page.getByLabel("School email").fill(email);
      await page.getByLabel("Password").fill("correct horse battery");
      await page.getByRole("button", { name: "Create account" }).click();
      if (attempt === 1) await expect(page).toHaveURL(/\/profile$/);
    }

    await expect(page.locator("form").getByRole("alert")).toContainText(
      "An account with this email already exists.",
    );
  });
});
