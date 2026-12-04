import { expect, test } from "@playwright/test";

// US-02 log in / log out / route protection, desktop and mobile web.
//
// STATUS: the signed-out redirect tests need NO database (the proxy checks the session cookie).
// Every scenario that needs a real account (sign up, log in, log out, suspended user) needs the
// database (issue #1) and AUTH_SECRET, so it only runs with E2E_DATABASE=1 and is otherwise
// reported as SKIPPED, never as passed. Those scenarios have NOT been run yet.

const NEEDS_DATABASE = "Needs the database (issue #1). Set E2E_DATABASE=1 once migrations exist.";

test.describe("route protection (US-02 AC4)", () => {
  test("redirects a signed-out visit to a protected page to /login", async ({ page }) => {
    await page.goto("/explore");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fexplore$/);
    await expect(page.getByRole("heading", { level: 1, name: "Welcome back" })).toBeVisible();
  });

  test("keeps the requested path and query in callbackUrl", async ({ page }) => {
    await page.goto("/activities/abc?tab=members");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Factivities%2Fabc%3Ftab%3Dmembers$/);
  });

  test("lets a signed-out visitor see the public pages", async ({ page }) => {
    for (const path of ["/", "/login", "/signup"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path === "/" ? "/$" : path + "$"}`));
    }
  });

  test("returns 401 from protected API routes when not signed in", async ({ request }) => {
    // Needs no database: with no session cookie, requireUser() answers before any lookup.
    const join = await request.post("/api/v1/activities/some-activity/requests", { data: {} });
    expect(join.status()).toBe(401);
    expect((await join.json()).error.code).toBe("UNAUTHENTICATED");

    const withdraw = await request.patch("/api/v1/requests/some-request", {
      data: { status: "WITHDRAWN" },
    });
    expect(withdraw.status()).toBe(401);
    expect((await withdraw.json()).error.code).toBe("UNAUTHENTICATED");
  });

  test("checks authentication before reading the request body", async ({ request }) => {
    // A signed-out caller with a malformed body gets 401, not 400: auth comes first.
    const response = await request.post("/api/v1/activities/some-activity/requests", {
      headers: { "content-type": "application/json" },
      data: "{not json",
    });
    expect(response.status()).toBe(401);
  });
});

test.describe("log in (US-02)", () => {
  test("shows the empty-field errors without calling the server", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByLabel("School email")).toHaveAccessibleDescription(
      "Enter your school email.",
    );
    await expect(page.getByLabel("Password")).toHaveAccessibleDescription("Enter your password.");
  });

  test("shows the generic error for wrong credentials (US-02 AC2)", async ({ page }) => {
    // Without a database this also fails closed to the same generic message, so this test is
    // only meaningful as a real credential check when E2E_DATABASE=1.
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    await page.goto("/login");
    await page.getByLabel("School email").fill("nobody@northeastern.edu");
    await page.getByLabel("Password").fill("not the password");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.locator("form").getByRole("alert")).toContainText(
      "Email or password is incorrect.",
    );
  });

  test("signs up, logs out, logs in and reaches a protected page (US-02 AC1, AC3)", async ({
    page,
  }) => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    const email = `e2e-login-${Date.now()}-${Math.floor(Math.random() * 1e6)}@northeastern.edu`;
    const password = "correct horse battery";

    await page.goto("/signup");
    await page.getByLabel("Name").fill("E2E Login");
    await page.getByLabel("School email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/profile$/);

    // Logout is placed in the profile page / TopNav by T13 and Haoran's layout; until then
    // this step cannot be driven through the UI.
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/explore");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fexplore$/);
    await page.getByLabel("School email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/explore$/);
  });

  test("tells a suspended user only after the correct password (US-02 AC5)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    // Needs a seeded SUSPENDED user (#20) or an admin action (T10). Not implemented yet.
    test.fixme(true, "Needs a suspended user fixture (seed #20 or the admin dashboard T10).");
  });
});
