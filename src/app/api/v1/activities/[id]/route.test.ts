// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/services/activities", () => ({ getActivityDetail: vi.fn() }));
vi.mock("@/lib/services/join-requests", () => ({ getViewerJoinState: vi.fn() }));

import { requireUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/api/http-error";
import { getActivityDetail, type ActivityDetail } from "@/lib/services/activities";
import { getViewerJoinState } from "@/lib/services/join-requests";
import { GET } from "@/app/api/v1/activities/[id]/route";

const viewer = { id: "me", name: "Me", email: "me@northeastern.edu", role: "USER" as const };
const detail: ActivityDetail = {
  id: "act-1",
  title: "Pickup basketball",
  category: "SPORTS",
  description: "",
  startTime: new Date("2026-12-02T21:00:00Z"),
  location: "Marino Center",
  capacity: 6,
  status: "OPEN",
  host: { id: "host-1", name: "Kevin Park", major: null, gradYear: null },
  members: [{ id: "host-1", name: "Kevin Park" }],
  memberCount: 1,
  spotsLeft: 5,
  pendingCount: null,
};

const get = (id = "act-1") =>
  GET(new Request(`http://localhost/api/v1/activities/${id}`), { params: Promise.resolve({ id }) });

describe("GET /api/v1/activities/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue(viewer);
    vi.mocked(getActivityDetail).mockResolvedValue(detail);
    vi.mocked(getViewerJoinState).mockResolvedValue({ viewerState: "pending", requestId: "req-1" });
  });

  it("returns 401 when not signed in", async () => {
    vi.mocked(requireUser).mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const res = await get();
    expect(res.status).toBe(401);
    expect(getActivityDetail).not.toHaveBeenCalled();
  });

  it("returns the activity, its members and the viewer's state as { data } (US-06 AC1, AC2)", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data).toMatchObject({ id: "act-1", members: [{ id: "host-1", name: "Kevin Park" }], spotsLeft: 5 });
    expect(data.startTime).toBe("2026-12-02T21:00:00.000Z");
    expect(data.viewer).toEqual({ state: "pending", requestId: "req-1" });
    expect(getActivityDetail).toHaveBeenCalledWith("me", "act-1");
  });

  it("tells the host they host it without asking the join service (US-06 AC2)", async () => {
    vi.mocked(getActivityDetail).mockResolvedValue({ ...detail, host: { ...detail.host, id: "me" }, pendingCount: 2 });
    const { data } = await (await get()).json();
    expect(data.viewer).toEqual({ state: "host" });
    expect(data.pendingCount).toBe(2);
    expect(getViewerJoinState).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown activity (US-06)", async () => {
    vi.mocked(getActivityDetail).mockRejectedValue(new HttpError(404, "NOT_FOUND", "That activity doesn't exist."));
    const res = await get("missing");
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("NOT_FOUND");
  });
});
