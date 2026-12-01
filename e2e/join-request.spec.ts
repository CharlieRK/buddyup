import { expect, test } from "@playwright/test";

// US-07 request to join, withdraw and My activities, desktop and mobile web.
//
// STATUS: the signed-out checks need NO database. Everything that needs real accounts and
// activities needs the database (issue #1) and the activities service (issue #7), so it only
// runs with E2E_DATABASE=1 and is otherwise reported as SKIPPED, never as passed. Those
// scenarios have NOT been run.

const NEEDS_DATABASE =
  "Needs the database (#1) and Haoran's activities (#7). Set E2E_DATABASE=1 once they exist.";

test.describe("My activities and join requests, signed out (US-07)", () => {
  test("redirects a signed-out visit to My activities to /login", async ({ page }) => {
    await page.goto("/me/activities");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fme%2Factivities$/);
  });

  test("keeps the selected tab in the callbackUrl", async ({ page }) => {
    await page.goto("/me/activities?tab=requested");
    await expect(page).toHaveURL(
      /\/login\?callbackUrl=%2Fme%2Factivities%3Ftab%3Drequested$/,
    );
  });

  test("answers 401 to a join request and to a withdrawal when not signed in", async ({
    request,
  }) => {
    const join = await request.post("/api/v1/activities/some-activity/requests", {
      data: { message: "Can I join?" },
    });
    expect(join.status()).toBe(401);
    const withdraw = await request.patch("/api/v1/requests/some-request", {
      data: { status: "WITHDRAWN" },
    });
    expect(withdraw.status()).toBe(401);
  });
});

test.describe("request to join and withdraw (US-07)", () => {
  test("user B requests to join user A's activity, sees Waiting for A, then withdraws (US-07 AC1, AC4)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    // Needs: two accounts (sign-up flow or seed #20), an activity created by A (#7), and the
    // detail page rendering JoinRequestButton (#9). Steps: B opens /activities/<id>, clicks
    // "Request to join", types a message, "Send request" -> "Waiting for <A>" -> "Withdraw
    // request" -> back to "Request to join"; /me/activities?tab=requested lists it while pending.
    test.fixme(true, "Not implemented yet: needs the activity detail page and seeded activities.");
  });

  test("the host cannot request to join their own activity (US-07 AC2)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    test.fixme(true, "Not implemented yet: needs seeded activities.");
  });

  test("a second request for the same activity is rejected (US-07 AC3)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    test.fixme(true, "Not implemented yet: needs seeded activities.");
  });

  test("My activities lists pending and approved activities of the signed-in user only (US-07 AC5)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    test.fixme(true, "Not implemented yet: needs seeded activities and requests.");
  });
});
