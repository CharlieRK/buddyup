import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  db: { activity: { findMany: vi.fn() } },
}));

import { db } from "@/lib/db";
import { FEED_LIMIT, listUpcomingActivities } from "@/lib/services/activities";
import { campusDayEnd } from "@/lib/time/campus-time";

const now = new Date("2026-12-02T15:00:00Z");

type Row = {
  id: string;
  title: string;
  category: string;
  startTime: Date;
  location: string;
  capacity: number;
  hostId: string;
  host: { name: string };
  _count: { joinRequests: number };
  joinRequests: { status: "PENDING" | "APPROVED" }[];
};

const row = (overrides: Partial<Row> = {}): Row => ({
  id: "act-1",
  title: "Pickup basketball",
  category: "SPORTS",
  startTime: new Date("2026-12-02T21:00:00Z"),
  location: "Marino Center",
  capacity: 6,
  hostId: "host-1",
  host: { name: "Kevin Park" },
  _count: { joinRequests: 1 },
  joinRequests: [],
  ...overrides,
});

const query = () =>
  vi.mocked(db.activity.findMany).mock.calls[0][0] as unknown as {
    where: Record<string, unknown>;
    orderBy: unknown;
    take: number;
  };

describe("listUpcomingActivities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(db.activity.findMany).mockResolvedValue([row()] as never);
  });

  it("asks only for open or full activities that start after now (US-05 AC1, AC5)", async () => {
    await listUpcomingActivities({ viewerId: "me", date: "all", now });
    expect(query().where).toEqual({ status: { in: ["OPEN", "FULL"] }, startTime: { gt: now } });
  });

  it("sorts by start time, soonest first, and caps the list (US-05 AC1)", async () => {
    await listUpcomingActivities({ viewerId: "me", date: "all", now });
    expect(query().orderBy).toEqual({ startTime: "asc" });
    expect(query().take).toBe(FEED_LIMIT);
  });

  it("filters by category (US-05 AC3)", async () => {
    await listUpcomingActivities({ viewerId: "me", category: "FOOD", date: "all", now });
    expect(query().where).toMatchObject({ category: "FOOD" });
  });

  it("limits Today to the rest of the campus day (US-05 AC3)", async () => {
    await listUpcomingActivities({ viewerId: "me", date: "today", now });
    expect(query().where).toMatchObject({ startTime: { gt: now, lt: campusDayEnd(now, 0) } });
  });

  it("limits This week to the next 7 campus days, counting today (US-05 AC3)", async () => {
    await listUpcomingActivities({ viewerId: "me", date: "week", now });
    expect(query().where).toMatchObject({ startTime: { gt: now, lt: campusDayEnd(now, 6) } });
  });

  it("returns what each card shows: title, category, time, location, host and spots (US-05 AC2)", async () => {
    const [item] = await listUpcomingActivities({ viewerId: "me", date: "all", now });
    expect(item).toEqual({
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
    });
  });

  it("counts the host plus approved requests and never goes below zero spots (US-05 AC2)", async () => {
    vi.mocked(db.activity.findMany).mockResolvedValue([row({ capacity: 4, _count: { joinRequests: 5 } })] as never);
    const [item] = await listUpcomingActivities({ viewerId: "me", date: "all", now });
    expect(item.memberCount).toBe(6);
    expect(item.spotsLeft).toBe(0);
  });

  it("flags activities the viewer hosts, joined, or asked to join (US-05 AC2)", async () => {
    vi.mocked(db.activity.findMany).mockResolvedValue([
      row({ id: "hosting", hostId: "me" }),
      row({ id: "joined", joinRequests: [{ status: "APPROVED" }] }),
      row({ id: "requested", joinRequests: [{ status: "PENDING" }] }),
      row({ id: "none" }),
    ] as never);
    const items = await listUpcomingActivities({ viewerId: "me", date: "all", now });
    expect(items.map((i) => [i.id, i.viewer])).toEqual([
      ["hosting", "HOSTING"],
      ["joined", "JOINED"],
      ["requested", "REQUESTED"],
      ["none", null],
    ]);
  });

  it("only loads the viewer's own pending or approved request (US-05 AC2)", async () => {
    await listUpcomingActivities({ viewerId: "me", date: "all", now });
    const select = (
      vi.mocked(db.activity.findMany).mock.calls[0][0] as unknown as {
        select: { joinRequests: { where: unknown } };
      }
    ).select;
    expect(select.joinRequests.where).toEqual({ userId: "me", status: { in: ["PENDING", "APPROVED"] } });
  });
});
