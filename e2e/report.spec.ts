import { expect, test } from "@playwright/test";

// US-12 report an activity or user.
//
// STATUS: the signed-out API checks need NO database. Reporting for real needs accounts, the
// activity page (Haoran, #7) and the database (#1), so those scenarios only run with E2E_DATABASE=1
// and are otherwise SKIPPED, never passed. They have NOT been run.

const NEEDS_DATABASE =
  "Needs the database (#1), Haoran's activity page (#7) and the profile page (T13). Set E2E_DATABASE=1 once they exist.";

test.describe("report, signed out (US-12)", () => {
  test("answers 401 to submitting a report when not signed in", async ({ request }) => {
    const response = await request.post("/api/v1/reports", {
      data: { targetType: "ACTIVITY", targetId: "some-id", reason: "SPAM" },
    });
    expect(response.status()).toBe(401);
    expect(await response.text()).not.toMatch(/some-id/);
  });

  test("answers 401 before reading a malformed body", async ({ request }) => {
    const response = await request.post("/api/v1/reports", {
      headers: { "content-type": "application/json" },
      data: "{not json",
    });
    expect(response.status()).toBe(401);
  });

  test("does not expose a way to list reports", async ({ request }) => {
    const response = await request.get("/api/v1/reports");
    expect(response.status()).toBe(405);
  });
});

test.describe("report, signed in (US-12)", () => {
  test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);

  test("a participant reports an activity with a reason and sees the confirmation (US-12 AC1, AC2, AC4)", async ({
    page,
  }) => {
    await page.goto("/activities/seeded-activity");
    await page.getByRole("button", { name: "Report this activity" }).click();
    const dialog = page.getByRole("dialog", { name: "Report this activity" });
    await dialog.getByRole("radio", { name: "Spam" }).check();
    await dialog.getByLabel("Details (optional)").fill("Looks like an advert.");
    await dialog.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByRole("status")).toContainText("Report sent");
    await expect(page.getByRole("button", { name: "Reported" })).toBeDisabled();
  });
});
