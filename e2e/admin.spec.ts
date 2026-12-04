import { expect, test } from "@playwright/test";

// US-13 admin moderation dashboard.
//
// STATUS: the signed-out checks need NO database. Moderating for real needs an admin account
// (seed #20), reports and the database (#1), so those scenarios only run with E2E_DATABASE=1 and
// are otherwise SKIPPED, never passed. They have NOT been run.

const NEEDS_DATABASE =
  "Needs the database (#1) and seeded admin, student and report rows (#20). Set E2E_DATABASE=1 once they exist.";

test.describe("admin, signed out (US-13 AC1)", () => {
  test("redirects /admin to log in with /admin as the callback", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fadmin/);
  });

  test("answers 401 to listing reports when not signed in", async ({ request }) => {
    const response = await request.get("/api/v1/admin/reports");
    expect(response.status()).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
  });

  test("answers 401 to resolving a report before reading a malformed body", async ({ request }) => {
    const response = await request.patch("/api/v1/admin/reports/some-id", {
      headers: { "content-type": "application/json" },
      data: "{not json",
    });
    expect(response.status()).toBe(401);
  });

  test("answers 401 to changing a user's status when not signed in", async ({ request }) => {
    const response = await request.patch("/api/v1/admin/users/some-id", { data: { status: "SUSPENDED" } });
    expect(response.status()).toBe(401);
    expect(await response.text()).not.toMatch(/some-id/);
  });
});

test.describe("admin, signed in (US-13)", () => {
  test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
  test.skip(!process.env.E2E_PASSWORD, "Set E2E_PASSWORD to the seed (#20) account password.");

  async function logIn(page: import("@playwright/test").Page, email: string) {
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(process.env.E2E_PASSWORD ?? "");
    await page.getByRole("button", { name: "Log in" }).click();
  }

  test("a student sees the 403 page at /admin (US-13 AC1)", async ({ page }) => {
    await logIn(page, "student@northeastern.edu");
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "You don't have access to this page" })).toBeVisible();
  });

  test("an admin dismisses one report and suspends a user, whose next request goes to log in (US-13 AC2, AC3, AC4, AC5)", async ({
    page,
    browser,
  }) => {
    const reported = await browser.newContext();
    const reportedPage = await reported.newPage();
    await logIn(reportedPage, "reported@northeastern.edu");

    await logIn(page, "admin@northeastern.edu");
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Moderation" })).toBeVisible();
    await expect(page.getByText("Open reports")).toBeVisible();

    const activityRow = page.getByRole("row", { name: /Activity:/ }).first();
    await activityRow.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.getByRole("status")).toContainText("Report dismissed");

    const userRow = page.getByRole("row", { name: /User:/ }).first();
    await userRow.getByRole("button", { name: "Suspend user" }).click();
    await page.getByRole("button", { name: "Confirm suspend" }).click();
    await expect(page.getByRole("status")).toContainText("User suspended");

    await reportedPage.goto("/me/activities");
    await expect(reportedPage).toHaveURL(/\/login/);
    await reported.close();
  });
});
