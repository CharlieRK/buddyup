import { expect, test } from "@playwright/test";

// #18 API docs, desktop and mobile web (the `desktop` and `mobile` projects).
//
// STATUS: the raw spec and the signed-out redirect need no database. The Swagger UI page is for
// signed-in users (decided with Haoran), so that scenario only runs with E2E_DATABASE=1 and is
// otherwise reported as SKIPPED, never as passed.

const NEEDS_DATABASE = "Needs the database (issue #1). Set E2E_DATABASE=1 once migrations exist.";

test("serves the OpenAPI document without a session (#18 AC1)", async ({ request }) => {
  const response = await request.get("/api/openapi.json");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { openapi: string; paths: Record<string, unknown> };
  expect(body.openapi).toBe("3.0.3");
  expect(Object.keys(body.paths)).toContain("/api/v1/activities/{id}/requests");
});

test("redirects a signed-out visit to /login (#18)", async ({ page }) => {
  await page.goto("/api-docs");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fapi-docs$/);
});

test.describe("Swagger UI (#18 AC2)", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    const email = `e2e-docs-${Date.now()}-${Math.floor(Math.random() * 1e6)}@northeastern.edu`;
    await page.goto("/signup");
    await page.getByLabel("Name").fill("E2E Reader");
    await page.getByLabel("School email").fill(email);
    await page.getByLabel("Password").fill("correct horse battery");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/profile$/);
  });

  test("lists the API operations (#18 AC2)", async ({ page }) => {
    await page.goto("/api-docs");
    await expect(page.getByRole("heading", { level: 1, name: "API documentation" })).toBeVisible();
    const reference = page.getByRole("region", { name: "API reference" });
    await expect(reference.getByText("/api/v1/activities/{id}/requests").first()).toBeVisible();
    await expect(reference.getByText("/api/v1/admin/users/{id}")).toBeVisible();
    // Swagger UI renders the spec title as its own h1; the page keeps exactly one.
    await expect(page.locator("h1:visible")).toHaveCount(1);
  });

  test("expands an operation to its request body and responses (#18 AC3)", async ({ page }) => {
    await page.goto("/api-docs");
    const reference = page.getByRole("region", { name: "API reference" });
    // This one has the widest responses table (three 409 codes).
    await reference
      .getByRole("button", { name: /POST \/api\/v1\/activities\/\{id\}\/requests Ask to join/ })
      .click();
    // Swagger UI gives the open operation no accessible name, only this class.
    const details = reference.locator(".opblock.is-open");
    await expect(details.getByText("Request body")).toBeVisible();
    await expect(details.getByRole("cell", { name: "201" })).toBeVisible();
    await expect(details.getByRole("cell", { name: "401" })).toBeVisible();

    // The responses table is wider than a phone: it scrolls inside the panel, not the page.
    // Checked at 360px, the narrowest width the app supports (AGENTS.md 5.2).
    await page.setViewportSize({ width: 360, height: 800 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
