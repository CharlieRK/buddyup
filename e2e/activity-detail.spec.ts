import { expect, test, type Page } from "@playwright/test";

// US-06 activity detail, desktop and mobile web (the `desktop` and `mobile` projects).
//
// STATUS: the signed-out redirect needs no database. The host scenario needs the database
// (E2E_DATABASE=1). The participant scenario also needs #10's join request store, which still
// fails closed until it is bound to lib/db.ts (its TODO(#1)), so it is test.fixme until then.

const NEEDS_DATABASE = "Needs the database (issue #1). Set E2E_DATABASE=1 once migrations exist.";

async function signUp(page: Page, name: string) {
  const email = `e2e-detail-${Date.now()}-${Math.floor(Math.random() * 1e6)}@northeastern.edu`;
  await page.goto("/signup");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("School email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/profile$/);
}

async function createActivity(page: Page, title: string): Promise<string> {
  const res = await page.request.post("/api/v1/activities", {
    data: {
      title,
      category: "SPORTS",
      description: "Casual game, all levels welcome.",
      startTime: new Date(Date.now() + 48 * 3600_000).toISOString(),
      location: "Rec center, court 2",
      capacity: 6,
    },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).data.id as string;
}

test.describe("route protection (US-06)", () => {
  test("redirects a signed-out visit to /login and remembers the activity", async ({ page }) => {
    await page.goto("/activities/some-activity");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Factivities%2Fsome-activity$/);
  });
});

test.describe("activity detail (US-06)", () => {
  test.beforeEach(() => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
  });

  test("shows the host every field, the members and Manage requests (US-06 AC1, AC2)", async ({ page }) => {
    await signUp(page, "E2E Host");
    const title = `E2E detail ${Date.now()}`;
    const id = await createActivity(page, title);
    await page.goto(`/activities/${id}`);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByText("Rec center, court 2")).toBeVisible();
    await expect(page.getByText("Up to 6 people")).toBeVisible();
    await expect(page.getByText("Casual game, all levels welcome.")).toBeVisible();
    const panel = page.getByRole("region", { name: "Who's going" });
    await expect(panel.getByRole("img", { name: "1 of 6 spots taken" })).toBeVisible();
    await expect(panel.getByText("5 spots left")).toBeVisible();
    await expect(page.getByRole("link", { name: "Manage requests (0)" })).toHaveAttribute(
      "href",
      `/activities/${id}/requests`,
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });

  test.fixme("offers another student Request to join (US-06 AC2)", async () => {
    // Needs #10's join request store bound to lib/db.ts (TODO(#1)): sign up a host, create an
    // activity, sign up a second student in a new context, open the page, expect "Request to join".
  });
});
