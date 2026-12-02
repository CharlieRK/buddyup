import { expect, test, type Page } from "@playwright/test";

// US-04 create activity UI, desktop and mobile web (the `desktop` and `mobile` projects).
//
// STATUS: only the signed-out redirect needs no database (the proxy checks the session cookie).
// Every other scenario needs a signed-in user, and the page re-reads that user from the database
// (requirePageUser), so it needs the database (issue #1) and AUTH_SECRET. Those scenarios only
// run with E2E_DATABASE=1 and are otherwise reported as SKIPPED, never as passed. They have NOT
// been run yet. The full submit is out of scope here: the detail page (#9) doesn't exist, so the
// redirect after "Post activity" would land on a 404.

const NEEDS_DATABASE = "Needs the database (issue #1). Set E2E_DATABASE=1 once migrations exist.";

function futureDate(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

async function signUp(page: Page) {
  const email = `e2e-create-${Date.now()}-${Math.floor(Math.random() * 1e6)}@northeastern.edu`;
  await page.goto("/signup");
  await page.getByLabel("Name").fill("E2E Host");
  await page.getByLabel("School email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/profile$/);
}

test.describe("route protection (US-04)", () => {
  test("redirects a signed-out visit to /login and remembers the page", async ({ page }) => {
    await page.goto("/activities/new");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Factivities%2Fnew$/);
  });
});

test.describe("create activity page (US-04)", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    await signUp(page);
    await page.goto("/activities/new");
  });

  test("renders the form and the live preview (US-04 AC1, AC2)", async ({ page }) => {
    await expect(page.getByRole("heading", { level: 1, name: "Create activity" })).toBeVisible();
    const categories = page.getByRole("group", { name: "Category" });
    await expect(categories.getByRole("button")).toHaveCount(7);
    await expect(categories.getByRole("button", { name: "Sports" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("region", { name: "Preview of your card" })).toContainText(
      "3 spots left",
    );
    await expect(page.getByRole("button", { name: "Post activity" })).toBeVisible();
  });

  test("fits the viewport with touch-sized controls (US-04 AC1)", async ({ page }, testInfo) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    for (const name of ["Post activity", "Decrease capacity", "Increase capacity", "Food"]) {
      const box = await page.getByRole("button", { name, exact: true }).boundingBox();
      expect(box?.height ?? 0, `${name} on ${testInfo.project.name}`).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0, `${name} on ${testInfo.project.name}`).toBeGreaterThanOrEqual(44);
    }
  });

  test("shows inline errors under the empty fields (US-04 AC3)", async ({ page }) => {
    await page.getByRole("button", { name: "Post activity" }).click();
    await expect(page.getByRole("textbox", { name: "What are you doing?" })).toHaveAccessibleDescription(
      "Add a title.",
    );
    await expect(page.getByRole("textbox", { name: "Where" })).toHaveAccessibleDescription(
      "Add where you'll meet.",
    );
    // The time keeps its 18:00 default, so only Date is flagged (found by the Playwright MCP check).
    await expect(page.getByLabel("Date")).toHaveAccessibleDescription("Pick a date.");
    await expect(page.getByLabel("Date")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Time")).not.toHaveAttribute("aria-invalid");
    await expect(page).toHaveURL(/\/activities\/new$/);
  });

  test("rejects a start time in the past (US-04 AC3)", async ({ page }) => {
    await page.getByRole("textbox", { name: "What are you doing?" }).fill("Pickup soccer");
    await page.getByLabel("Date").fill(futureDate(-2));
    await page.getByRole("textbox", { name: "Where" }).fill("Marino rec center");
    await page.getByRole("button", { name: "Post activity" }).click();
    await expect(page.getByLabel("Time")).toHaveAccessibleDescription("Pick a time in the future.");
    await expect(page).toHaveURL(/\/activities\/new$/);
  });

  test("keeps capacity between 2 and 20 and previews spots left (US-04 AC1, AC5)", async ({
    page,
  }) => {
    const decrease = page.getByRole("button", { name: "Decrease capacity" });
    const increase = page.getByRole("button", { name: "Increase capacity" });
    const preview = page.getByRole("region", { name: "Preview of your card" });

    await decrease.click();
    await decrease.click();
    await expect(decrease).toBeDisabled();
    await expect(preview).toContainText("1 spot left");

    for (let i = 0; i < 18; i += 1) await increase.click();
    await expect(increase).toBeDisabled();
    await expect(preview).toContainText("19 spots left");
  });

  test("updates the preview as the host types (US-04 AC1)", async ({ page }) => {
    await page.getByRole("textbox", { name: "What are you doing?" }).fill("Ramen run");
    await page.getByRole("textbox", { name: "Where" }).fill("Huntington Ave");
    await page
      .getByRole("group", { name: "Category" })
      .getByRole("button", { name: "Food" })
      .click();
    const preview = page.getByRole("region", { name: "Preview of your card" });
    await expect(preview).toContainText("Ramen run");
    await expect(preview).toContainText("Huntington Ave");
    await expect(preview).toContainText("Food");
  });
});
