// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import type {
  ActivityForJoin,
  JoinRequestRecord,
  JoinRequestStore,
  JoinRequestTx,
  JoinRequestWithActivity,
  TransactionOptions,
} from "@/lib/services/join-request-store";
import { requestToJoin, withdrawRequest } from "@/lib/services/join-requests";

// Test double, not production code: an in-memory store that emulates the unique
// (activityId, userId) index and compare-and-set updates. Every operation yields to the event
// loop first, so two concurrent service calls really interleave between their read and write.
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const ACTIVITY: ActivityForJoin = {
  id: "act1",
  hostId: "host1",
  hostName: "Hana",
  title: "Pickup soccer",
  capacity: 10,
  status: "OPEN",
  approvedCount: 0,
};

type Fake = {
  store: JoinRequestStore;
  rows: Map<string, JoinRequestRecord>;
  transactionOptions: Array<TransactionOptions | undefined>;
};

function createFake(seed: JoinRequestRecord[] = []): Fake {
  const rows = new Map<string, JoinRequestRecord>(seed.map((row) => [row.id, row]));
  const transactionOptions: Array<TransactionOptions | undefined> = [];
  let nextId = 100;

  const findByPair = (activityId: string, userId: string) =>
    [...rows.values()].find((row) => row.activityId === activityId && row.userId === userId) ?? null;

  const tx: JoinRequestTx = {
    async getActivityForJoin(activityId) {
      await tick();
      return activityId === ACTIVITY.id ? { ...ACTIVITY } : null;
    },
    async findRequest(activityId, userId) {
      await tick();
      const row = findByPair(activityId, userId);
      return row ? { ...row } : null;
    },
    async findRequestWithActivity(requestId): Promise<JoinRequestWithActivity | null> {
      await tick();
      const row = rows.get(requestId);
      if (!row) return null;
      return { ...row, activity: { id: ACTIVITY.id, hostId: ACTIVITY.hostId, status: ACTIVITY.status } };
    },
    async createRequest(data) {
      await tick();
      // The unique index decides: the check and the insert are one atomic step.
      if (findByPair(data.activityId, data.userId)) {
        throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
      }
      const row: JoinRequestRecord = {
        id: `r${nextId++}`,
        activityId: data.activityId,
        userId: data.userId,
        message: data.message,
        status: "PENDING",
        createdAt: new Date("2026-12-01T15:00:00.000Z"),
      };
      rows.set(row.id, row);
      return { ...row };
    },
    async reopenWithdrawnRequest(requestId, message) {
      await tick();
      const row = rows.get(requestId);
      if (!row || row.status !== "WITHDRAWN") return null;
      const updated = { ...row, status: "PENDING" as const, message };
      rows.set(requestId, updated);
      return { ...updated };
    },
    async markActivityFull() {
      return false;
    },
    async listPendingForActivity() {
      return [];
    },
    async countPendingRequests(userId) {
      await tick();
      return [...rows.values()].filter((row) => row.userId === userId && row.status === "PENDING").length;
    },
    async transitionRequest(requestId, from, to) {
      await tick();
      const row = rows.get(requestId);
      if (!row || row.status !== from) return null;
      const updated = { ...row, status: to };
      rows.set(requestId, updated);
      return { ...updated };
    },
  };

  const store: JoinRequestStore = {
    transaction: (fn, options) => {
      transactionOptions.push(options);
      return fn(tx);
    },
    listForUser: async () => [],
  };
  return { store, rows, transactionOptions };
}

function seedRow(overrides: Partial<JoinRequestRecord>): JoinRequestRecord {
  return {
    id: "r1",
    activityId: "act1",
    userId: "u1",
    message: null,
    status: "PENDING",
    createdAt: new Date("2026-12-01T14:00:00.000Z"),
    ...overrides,
  };
}

function expectRejectedWith(result: PromiseSettledResult<unknown>, status: number, code: string) {
  expect(result.status).toBe("rejected");
  if (result.status !== "rejected") return;
  expect(result.reason).toBeInstanceOf(HttpError);
  expect(result.reason).toMatchObject({ status, code });
}

let fake: Fake;
beforeEach(() => {
  fake = createFake();
});

describe("concurrent join requests", () => {
  it("lets exactly one of two simultaneous requests by the same user through (US-07 AC3, concurrency)", async () => {
    const results = await Promise.allSettled([
      requestToJoin({ id: "u1" }, "act1", { message: "first" }, fake.store),
      requestToJoin({ id: "u1" }, "act1", { message: "second" }, fake.store),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expectRejectedWith(rejected[0] as PromiseSettledResult<unknown>, 409, "DUPLICATE_REQUEST");
    expect(fake.rows.size).toBe(1);
  });

  it("lets exactly one of two simultaneous re-requests after WITHDRAWN succeed (US-07 AC3, concurrency)", async () => {
    fake = createFake([seedRow({ status: "WITHDRAWN" })]);
    const results = await Promise.allSettled([
      requestToJoin({ id: "u1" }, "act1", {}, fake.store),
      requestToJoin({ id: "u1" }, "act1", {}, fake.store),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected).toHaveLength(1);
    expectRejectedWith(rejected[0] as PromiseSettledResult<unknown>, 409, "DUPLICATE_REQUEST");
    expect(fake.rows.size).toBe(1);
    expect(fake.rows.get("r1")?.status).toBe("PENDING");
  });

  it("lets exactly one of two simultaneous withdrawals succeed (US-07 AC4, concurrency)", async () => {
    fake = createFake([seedRow({ status: "PENDING" })]);
    const results = await Promise.allSettled([
      withdrawRequest({ id: "u1" }, "r1", fake.store),
      withdrawRequest({ id: "u1" }, "r1", fake.store),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expectRejectedWith(rejected[0] as PromiseSettledResult<unknown>, 409, "INVALID_STATE");
    expect(fake.rows.get("r1")?.status).toBe("WITHDRAWN");
  });

  it("does not affect a different user requesting at the same time (US-07 AC1, concurrency)", async () => {
    const results = await Promise.allSettled([
      requestToJoin({ id: "u1" }, "act1", {}, fake.store),
      requestToJoin({ id: "u2" }, "act1", {}, fake.store),
    ]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
    expect(fake.rows.size).toBe(2);
    expect([...fake.rows.values()].map((row) => row.userId).sort()).toEqual(["u1", "u2"]);
  });

  it("never opens a transaction without an explicit isolation option (concurrency)", async () => {
    fake = createFake([seedRow({ id: "r1", userId: "u1", status: "PENDING" })]);
    await requestToJoin({ id: "u2" }, "act1", {}, fake.store);
    await withdrawRequest({ id: "u1" }, "r1", fake.store);
    expect(fake.transactionOptions.length).toBeGreaterThanOrEqual(2);
    for (const options of fake.transactionOptions) {
      expect(options).toBeDefined();
      expect(["ReadCommitted", "RepeatableRead", "Serializable"]).toContain(options?.isolation);
    }
  });
});
