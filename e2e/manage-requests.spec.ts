import { expect, test } from "@playwright/test";

// US-08 approve and decline join requests, desktop and mobile web.
//
// STATUS: the signed-out checks need NO database. Everything that needs real accounts, activities
// and requests needs the database (issue #1) and the activities service (issue #7), so it only
// runs with E2E_DATABASE=1 and is otherwise reported as SKIPPED, never as passed. Those scenarios
// have NOT been run.

const NEEDS_DATABASE =
  "Needs the database (#1) and Haoran's activities (#7). Set E2E_DATABASE=1 once they exist.";

const CALLBACK = /\/login\?callbackUrl=%2Factivities%2Fsome-id%2Frequests$/;

test.describe("manage requests, signed out (US-08)", () => {
  test("redirects a signed-out visit to the manage requests page to /login with a callbackUrl", async ({
    page,
  }) => {
    await page.goto("/activities/some-id/requests");
    await expect(page).toHaveURL(CALLBACK);
  });

  test("redirects a signed-out visit at a 360px mobile viewport too", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/activities/some-id/requests");
    await expect(page).toHaveURL(CALLBACK);
  });

  test("answers 401 to listing the requests when not signed in", async ({ request }) => {
    const response = await request.get("/api/v1/activities/some-id/requests");
    expect(response.status()).toBe(401);
  });

  test("answers 401 to approving or declining when not signed in", async ({ request }) => {
    for (const status of ["APPROVED", "DECLINED"]) {
      const response = await request.patch("/api/v1/requests/some-request", { data: { status } });
      expect(response.status()).toBe(401);
    }
  });
});

test.describe("approve and decline join requests (US-08)", () => {
  test("host A sees user B's pending request with profile summary and message (US-08 AC1)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    // Needs: two accounts, an activity hosted by A (#7), a pending request from B with a message.
    // Steps: A opens /activities/<id>/requests and sees B's name, major, year, interests, message.
    test.fixme(true, "Not implemented yet: needs seeded activities and requests.");
  });

  test("host approves a request and the seat counter and toast update (US-08 AC2)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    // Steps: click "Approve <B>" -> toast "Request approved", counter goes from "N of M" to "N+1 of M".
    test.fixme(true, "Not implemented yet: needs seeded activities and requests.");
  });

  test("host declines a request and the seat counter does not change (US-08 AC2)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    // Steps: click "Decline <B>" -> toast "Request declined", counter unchanged.
    test.fixme(true, "Not implemented yet: needs seeded activities and requests.");
  });

  test("approving the last spot makes the activity Full automatically (US-08 AC4)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    // Steps: capacity 2 activity, approve the only request -> counter shows "Full", the detail page
    // and Explore show "Full", the remaining Approve buttons are disabled.
    test.fixme(true, "Not implemented yet: needs seeded activities and requests.");
  });

  test("approving is blocked when the activity is full (US-08 AC3)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    // Steps: with a full activity and a second pending request, Approve is disabled; a direct
    // PATCH {status: "APPROVED"} answers 409 ACTIVITY_FULL; Decline still works.
    test.fixme(true, "Not implemented yet: needs seeded activities and requests.");
  });

  test("a user who is not the host cannot manage requests (US-08 security)", async () => {
    test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);
    // Steps: B opens /activities/<id>/requests and sees "Only the host can manage requests."
    test.fixme(true, "Not implemented yet: needs seeded activities and requests.");
  });
});
