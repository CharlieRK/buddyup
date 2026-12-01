import { expect, test } from "@playwright/test";

// US-03 profile setup and editing.
//
// STATUS: the signed-out checks need NO database. Editing and viewing real profiles needs the
// database (#1) and seeded students (#20), so those scenarios only run with E2E_DATABASE=1 and are
// otherwise SKIPPED, never passed.

const NEEDS_DATABASE =
  "Needs the database (#1) and seeded student rows (#20). Set E2E_DATABASE=1 once they exist.";

test.describe("profile, signed out (US-03)", () => {
  test("redirects /profile to log in with /profile as the callback (US-03 AC2)", async ({ page }) => {
    await page.goto("/profile");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fprofile/);
  });

  test("redirects a public profile to log in (US-03 AC3)", async ({ page }) => {
    await page.goto("/users/abc");
    await expect(page).toHaveURL(/\/login/);
  });

  test("answers 401 to reading your profile when not signed in", async ({ request }) => {
    const response = await request.get("/api/v1/users/me");
    expect(response.status()).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
  });

  test("answers 401 to a profile update before reading a malformed body (security)", async ({ request }) => {
    const response = await request.patch("/api/v1/users/me", {
      headers: { "content-type": "application/json" },
      data: "{not json",
    });
    expect(response.status()).toBe(401);
  });

  test("answers 401 to a public profile without echoing the id (security)", async ({ request }) => {
    const response = await request.get("/api/v1/users/someid");
    expect(response.status()).toBe(401);
    expect(await response.text()).not.toMatch(/someid/);
  });
});

test.describe("profile, signed in (US-03)", () => {
  test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
  // The seed's password comes from the environment, never a literal in the repo.
  test.skip(!process.env.E2E_PASSWORD, "Set E2E_PASSWORD to the seed (#20) account password.");

  async function logIn(page: import("@playwright/test").Page, email: string) {
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(process.env.E2E_PASSWORD ?? "");
    await page.getByRole("button", { name: "Log in" }).click();
  }

  test("a student edits their profile and sees Profile saved (US-03 AC1, AC2)", async ({ page }) => {
    await logIn(page, "student@northeastern.edu");
    await page.goto("/profile");
    await page.getByRole("button", { name: "Edit profile" }).click();
    await page.getByLabel("Display name").fill("Sam Student");
    await page.getByLabel("Major").fill("Computer Science");
    await page.getByLabel("Interests").fill("Climbing");
    await page.getByRole("button", { name: "Add interest" }).click();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByRole("status")).toContainText("Profile saved");
    await expect(page.getByRole("heading", { name: "Sam Student" })).toBeVisible();
  });

  test("a student views another student's profile without their email (US-03 AC3)", async ({ page }) => {
    await logIn(page, "student@northeastern.edu");
    // The seeded host's id comes from the seed (#20).
    const hostId = process.env.E2E_HOST_ID ?? "seed-host";
    const api = await page.request.get(`/api/v1/users/${hostId}`);
    expect(api.status()).toBe(200);
    const { data } = await api.json();
    expect(JSON.stringify(data)).not.toContain("@northeastern.edu");

    await page.goto(`/users/${hostId}`);
    await expect(page.getByRole("heading", { name: data.name })).toBeVisible();
    await expect(page.locator("main")).not.toContainText("@northeastern.edu");
  });
});
