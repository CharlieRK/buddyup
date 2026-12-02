// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/services/activities", () => ({ listUpcomingActivities: vi.fn(), createActivity: vi.fn() }));

import { requireUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/api/http-error";
import { listUpcomingActivities } from "@/lib/services/activities";
import { GET } from "@/app/api/v1/activities/route";

const get = (query = "") => GET(new Request(`http://localhost/api/v1/activities${query}`));

describe("GET /api/v1/activities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue({ id: "me", name: "Me", email: "me@northeastern.edu", role: "USER" });
    vi.mocked(listUpcomingActivities).mockResolvedValue([
      {
        id: "act-1",
        title: "Pickup basketball",
        category: "SPORTS",
        startTime: new Date("2026-12-02T21:00:00Z"),
        location: "Marino Center",
        hostName: "Kevin Park",
        capacity: 6,
        memberCount: 2,
        spotsLeft: 4,
        viewer: null,
      },
    ]);
  });

  it("returns 401 when not signed in", async () => {
    vi.mocked(requireUser).mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const res = await get();
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHENTICATED");
    expect(listUpcomingActivities).not.toHaveBeenCalled();
  });

  it("checks auth before reading the query", async () => {
    vi.mocked(requireUser).mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const res = await get("?category=PARTY");
    expect(res.status).toBe(401);
  });

  it("returns the feed as { data } with ISO dates (US-05 AC1, AC2)", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ id: "act-1", hostName: "Kevin Park", spotsLeft: 4, viewer: null });
    expect(data[0].startTime).toBe("2026-12-02T21:00:00.000Z");
  });

  it("passes the viewer and the filters to the service (US-05 AC3)", async () => {
    await get("?category=STUDY&date=today");
    expect(listUpcomingActivities).toHaveBeenCalledWith({ viewerId: "me", category: "STUDY", date: "today" });
  });

  it("returns 400 with field errors for an unknown filter (US-05 AC3)", async () => {
    const res = await get("?category=PARTY&date=month");
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(Object.keys(error.fields).sort()).toEqual(["category", "date"]);
    expect(listUpcomingActivities).not.toHaveBeenCalled();
  });
});
