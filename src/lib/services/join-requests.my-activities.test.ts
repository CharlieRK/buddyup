// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JoinRequestStore, MyActivityItem } from "@/lib/services/join-request-store";
import { listMyRequests } from "@/lib/services/join-requests";

function item(
  id: string,
  status: "PENDING" | "APPROVED",
  startTime: string,
  userId = "u1",
): MyActivityItem {
  return {
    request: { id: `r-${id}`, userId, status },
    activity: {
      id,
      title: `Activity ${id}`,
      category: "SPORTS",
      startTime: new Date(startTime),
      location: "Marino",
      status: "OPEN",
      capacity: 4,
      approvedCount: 1,
      hostName: "Hana",
    },
  };
}

const listForUser = vi.fn<JoinRequestStore["listForUser"]>();
const store: JoinRequestStore = {
  transaction: () => Promise.reject(new Error("listMyRequests must not open a transaction")),
  listForUser,
};

beforeEach(() => {
  listForUser.mockReset();
  listForUser.mockResolvedValue([]);
});

describe("listMyRequests", () => {
  it("asks the store for the session user's requests only (US-07 AC5)", async () => {
    await listMyRequests({ id: "u1" }, store);
    expect(listForUser).toHaveBeenCalledTimes(1);
    expect(listForUser).toHaveBeenCalledWith("u1");
  });

  it("puts APPROVED requests under joined and PENDING under requested (US-07 AC5)", async () => {
    listForUser.mockResolvedValue([
      item("a", "APPROVED", "2026-12-05T14:00:00Z"),
      item("b", "PENDING", "2026-12-06T14:00:00Z"),
    ]);
    const result = await listMyRequests({ id: "u1" }, store);
    expect(result.joined.map((i) => i.activity.id)).toEqual(["a"]);
    expect(result.requested.map((i) => i.activity.id)).toEqual(["b"]);
  });

  it("returns two empty lists when the user has no requests (US-07 AC5)", async () => {
    expect(await listMyRequests({ id: "u1" }, store)).toEqual({ joined: [], requested: [] });
  });

  it("sorts each list by start time, soonest first (US-07 AC5)", async () => {
    listForUser.mockResolvedValue([
      item("late", "APPROVED", "2026-12-20T14:00:00Z"),
      item("soon", "APPROVED", "2026-12-02T14:00:00Z"),
      item("mid", "APPROVED", "2026-12-10T14:00:00Z"),
      item("p-late", "PENDING", "2026-12-22T14:00:00Z"),
      item("p-soon", "PENDING", "2026-12-03T14:00:00Z"),
    ]);
    const result = await listMyRequests({ id: "u1" }, store);
    expect(result.joined.map((i) => i.activity.id)).toEqual(["soon", "mid", "late"]);
    expect(result.requested.map((i) => i.activity.id)).toEqual(["p-soon", "p-late"]);
  });

  it("drops items that belong to another user even if the store returns them (security)", async () => {
    listForUser.mockResolvedValue([
      item("mine", "APPROVED", "2026-12-05T14:00:00Z", "u1"),
      item("theirs", "APPROVED", "2026-12-05T15:00:00Z", "u2"),
      item("theirs-pending", "PENDING", "2026-12-05T16:00:00Z", "u2"),
    ]);
    const result = await listMyRequests({ id: "u1" }, store);
    expect(result.joined.map((i) => i.activity.id)).toEqual(["mine"]);
    expect(result.requested).toEqual([]);
    expect(JSON.stringify(result)).not.toContain("theirs");
  });

  it("propagates store failures instead of returning partial data (US-07 AC5)", async () => {
    const boom = new Error("db down");
    listForUser.mockRejectedValue(boom);
    await expect(listMyRequests({ id: "u1" }, store)).rejects.toBe(boom);
  });
});
