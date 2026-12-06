import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  db: { activity: { findUnique: vi.fn() } },
}));

import { db } from "@/lib/db";
import { HttpError } from "@/lib/api/http-error";
import { getActivityDetail } from "@/lib/services/activities";

const row = (overrides: Record<string, unknown> = {}) => ({
  id: "act-1",
  title: "Pickup basketball, 3 on 3",
  category: "SPORTS",
  description: "Casual game, all levels welcome.",
  startTime: new Date("2026-12-02T21:00:00Z"),
  location: "Rec center, court 2",
  capacity: 6,
  status: "OPEN",
  host: { id: "host-1", name: "Kevin Park", major: "BS Computer Science", gradYear: 2028 },
  joinRequests: [{ user: { id: "u-2", name: "Leo Martins" } }],
  _count: { joinRequests: 3 },
  ...overrides,
});

const args = () =>
  vi.mocked(db.activity.findUnique).mock.calls[0][0] as unknown as {
    where: unknown;
    select: Record<string, unknown> & {
      host: { select: Record<string, boolean> };
      joinRequests: { where: unknown; orderBy: unknown; select: { user: { select: Record<string, boolean> } } };
      _count: { select: { joinRequests: { where: unknown } } };
    };
  };

describe("getActivityDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(db.activity.findUnique).mockResolvedValue(row() as never);
  });

  it("returns every activity field (US-06 AC1)", async () => {
    const detail = await getActivityDetail("viewer-1", "act-1");
    expect(args().where).toEqual({ id: "act-1" });
    expect(detail).toMatchObject({
      id: "act-1",
      title: "Pickup basketball, 3 on 3",
      category: "SPORTS",
      description: "Casual game, all levels welcome.",
      startTime: new Date("2026-12-02T21:00:00Z"),
      location: "Rec center, court 2",
      capacity: 6,
      status: "OPEN",
    });
  });

  it("returns the host's profile summary without private fields (US-06 AC1)", async () => {
    const detail = await getActivityDetail("viewer-1", "act-1");
    expect(detail.host).toEqual({ id: "host-1", name: "Kevin Park", major: "BS Computer Science", gradYear: 2028 });
    expect(args().select.host.select).toEqual({ id: true, name: true, major: true, gradYear: true });
  });

  it("lists the approved members with the host first, oldest approval next (US-06 AC1)", async () => {
    const detail = await getActivityDetail("viewer-1", "act-1");
    expect(detail.members).toEqual([
      { id: "host-1", name: "Kevin Park" },
      { id: "u-2", name: "Leo Martins" },
    ]);
    expect(args().select.joinRequests.where).toEqual({ status: "APPROVED" });
    expect(args().select.joinRequests.orderBy).toEqual({ createdAt: "asc" });
    expect(args().select.joinRequests.select.user.select).toEqual({ id: true, name: true });
  });

  it("counts members and spots left from the approved list (US-06 AC1)", async () => {
    const detail = await getActivityDetail("viewer-1", "act-1");
    expect(detail.memberCount).toBe(2);
    expect(detail.spotsLeft).toBe(4);
  });

  it("shows the pending count to the host only (US-06 AC2, Manage requests)", async () => {
    expect((await getActivityDetail("host-1", "act-1")).pendingCount).toBe(3);
    expect((await getActivityDetail("viewer-1", "act-1")).pendingCount).toBeNull();
    expect(args().select._count.select.joinRequests.where).toEqual({ status: "PENDING" });
  });

  it("returns 404 for an activity that doesn't exist (US-06)", async () => {
    vi.mocked(db.activity.findUnique).mockResolvedValue(null as never);
    await expect(getActivityDetail("viewer-1", "missing")).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("returns 404 for a malformed id without querying (US-06)", async () => {
    const error = await getActivityDetail("viewer-1", "../../etc").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 404 });
    expect(db.activity.findUnique).not.toHaveBeenCalled();
  });
});
