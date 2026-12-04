// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import type {
  ActivityStatus,
  HostRequestItem,
  JoinRequestRecord,
  JoinRequestStore,
  JoinRequestTx,
  TransactionOptions,
} from "@/lib/services/join-request-store";
import { MAX_SERIALIZATION_ATTEMPTS } from "@/lib/services/join-request-policy";
import {
  REQUEST_TRANSITIONS,
  changeRequestStatus,
  listRequestsForHost,
  withdrawRequest,
} from "@/lib/services/join-requests";

// Test double, not production code: an in-memory store that emulates compare-and-set updates,
// transaction rollback (state is restored when the callback throws) and, for Serializable
// transactions, one-at-a-time execution. Every operation yields to the event loop first.
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const HOST = { id: "host1" };
type Requester = HostRequestItem["requester"];
type Row = JoinRequestRecord & { requester: Requester };
type ActivityState = {
  id: string;
  hostId: string;
  hostName: string;
  title: string;
  capacity: number;
  status: ActivityStatus;
};

function requesterFor(userId: string): Requester {
  return { id: userId, name: `Name ${userId}`, major: "Computer Science", gradYear: 2027, interests: ["Chess"] };
}

function row(id: string, overrides: Partial<JoinRequestRecord> = {}): Row {
  const userId = overrides.userId ?? `u-${id}`;
  return {
    id,
    activityId: "act1",
    userId,
    message: `Hi from ${id}`,
    status: "PENDING",
    createdAt: new Date("2026-12-01T14:00:00.000Z"),
    requester: requesterFor(userId),
    ...overrides,
  };
}

function approvedRows(count: number): Row[] {
  return Array.from({ length: count }, (_, i) => row(`m${i + 1}`, { status: "APPROVED" }));
}

type Fake = {
  store: JoinRequestStore;
  tx: JoinRequestTx;
  rows: Map<string, Row>;
  activity: ActivityState;
  transactionOptions: TransactionOptions[];
  approvedCount: () => number;
};

function createFake(
  seed: Row[],
  activityOverrides: Partial<ActivityState> = {},
): Fake {
  const rows = new Map<string, Row>(seed.map((r) => [r.id, r]));
  const activity: ActivityState = {
    id: "act1",
    hostId: "host1",
    hostName: "Hana",
    title: "Pickup soccer",
    capacity: 4,
    status: "OPEN",
    ...activityOverrides,
  };
  const transactionOptions: TransactionOptions[] = [];
  const approvedCount = () => [...rows.values()].filter((r) => r.status === "APPROVED").length;
  const toRecord = ({ requester, ...record }: Row): JoinRequestRecord => {
    void requester; // the test row carries the requester for assertions; the record type does not
    return record;
  };

  const tx: JoinRequestTx = {
    async getActivityForJoin(activityId) {
      await tick();
      if (activityId !== activity.id) return null;
      return { ...activity, approvedCount: approvedCount() };
    },
    async findRequest() {
      throw new Error("not used by host decisions");
    },
    async findRequestWithActivity(requestId) {
      await tick();
      const found = rows.get(requestId);
      if (!found) return null;
      return {
        ...toRecord(found),
        activity: { id: activity.id, hostId: activity.hostId, status: activity.status },
      };
    },
    async createRequest() {
      throw new Error("not used by host decisions");
    },
    async countPendingRequests() {
      return 0;
    },
    async reopenWithdrawnRequest() {
      throw new Error("not used by host decisions");
    },
    async transitionRequest(requestId, from, to) {
      await tick();
      const found = rows.get(requestId);
      if (!found || found.status !== from) return null;
      const updated = { ...found, status: to };
      rows.set(requestId, updated);
      return toRecord(updated);
    },
    async markActivityFull(activityId) {
      await tick();
      if (activityId !== activity.id || activity.status !== "OPEN") return false;
      activity.status = "FULL";
      return true;
    },
    async listPendingForActivity(activityId) {
      await tick();
      return [...rows.values()]
        .filter((r) => r.activityId === activityId && r.status === "PENDING")
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((r) => ({ id: r.id, message: r.message, createdAt: r.createdAt, requester: r.requester }));
    },
  };

  // Serializable transactions run one after another, like Postgres would force by retrying.
  let queue: Promise<unknown> = Promise.resolve();
  async function run<T>(fn: (t: JoinRequestTx) => Promise<T>): Promise<T> {
    const snapshotRows = new Map(rows);
    const snapshotActivity = { ...activity };
    try {
      return await fn(tx);
    } catch (error) {
      // Emulated rollback: nothing the callback wrote survives a throw.
      rows.clear();
      for (const [key, value] of snapshotRows) rows.set(key, value);
      Object.assign(activity, snapshotActivity);
      throw error;
    }
  }

  const store: JoinRequestStore = {
    transaction: (fn, options) => {
      transactionOptions.push(options);
      if (options.isolation !== "Serializable") return run(fn);
      const result = queue.then(() => run(fn));
      queue = result.catch(() => undefined);
      return result;
    },
    listForUser: async () => [],
  };

  return { store, tx, rows, activity, transactionOptions, approvedCount };
}

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

function expectHttpError(error: unknown, status: number, code: string) {
  expect(error).toBeInstanceOf(HttpError);
  expect(error).toMatchObject({ status, code });
}

const serializationError = () => Object.assign(new Error("write conflict"), { code: "P2034" });

let fake: Fake;
beforeEach(() => {
  fake = createFake([row("r1")]);
});

describe("REQUEST_TRANSITIONS", () => {
  it.each(["APPROVED", "DECLINED"] as const)("lets the host move PENDING to %s (US-08 AC2)", (status) => {
    expect(REQUEST_TRANSITIONS[status]).toEqual({ from: ["PENDING"], actor: "host", implemented: true });
  });
});

describe("changeRequestStatus: approve", () => {
  it("approves a pending request for the host and reports the new capacity (US-08 AC2)", async () => {
    const result = await changeRequestStatus(HOST, "r1", "APPROVED", fake.store);
    expect(result).toEqual({
      id: "r1",
      activityId: "act1",
      status: "APPROVED",
      message: "Hi from r1",
      createdAt: "2026-12-01T14:00:00.000Z",
      activity: { id: "act1", capacity: 4, spotsTaken: 2, status: "OPEN" },
    });
    expect(fake.rows.get("r1")?.status).toBe("APPROVED");
  });

  it("counts spots as the host plus every approved request after the change (US-08 AC2)", async () => {
    fake = createFake([row("r1"), ...approvedRows(2)], { capacity: 6 });
    const result = await changeRequestStatus(HOST, "r1", "APPROVED", fake.store);
    expect(result).toMatchObject({ activity: { capacity: 6, spotsTaken: 4, status: "OPEN" } });
  });

  it("runs the approval in a Serializable transaction (US-08 AC3)", async () => {
    await changeRequestStatus(HOST, "r1", "APPROVED", fake.store);
    expect(fake.transactionOptions).toEqual([{ isolation: "Serializable" }]);
  });

  it("re-reads the activity inside the transaction instead of trusting the request lookup (US-08 AC3)", async () => {
    const spy = vi.spyOn(fake.tx, "getActivityForJoin");
    await changeRequestStatus(HOST, "r1", "APPROVED", fake.store);
    expect(spy).toHaveBeenCalledWith("act1");
  });

  it("answers 404 for a request that does not exist (US-08 AC2)", async () => {
    expectHttpError(await catchError(changeRequestStatus(HOST, "nope", "APPROVED", fake.store)), 404, "NOT_FOUND");
  });

  it("answers 403 to a user who is not the host and changes nothing (US-08 security)", async () => {
    const error = await catchError(changeRequestStatus({ id: "someone" }, "r1", "APPROVED", fake.store));
    expectHttpError(error, 403, "FORBIDDEN");
    expect(fake.rows.get("r1")?.status).toBe("PENDING");
  });

  it("answers 403 to the requester who tries to approve their own request (US-08 security)", async () => {
    expectHttpError(await catchError(changeRequestStatus({ id: "u-r1" }, "r1", "APPROVED", fake.store)), 403, "FORBIDDEN");
  });

  it("checks the host before the request state, so a non-host learns nothing (US-08 security)", async () => {
    fake = createFake([row("r1", { status: "WITHDRAWN" })], { status: "FULL" });
    expectHttpError(await catchError(changeRequestStatus({ id: "someone" }, "r1", "APPROVED", fake.store)), 403, "FORBIDDEN");
  });

  it("blocks approving when the activity is full by count and says ACTIVITY_FULL (US-08 AC3)", async () => {
    fake = createFake([row("r1"), ...approvedRows(3)], { capacity: 4 });
    const transition = vi.spyOn(fake.tx, "transitionRequest");
    expectHttpError(await catchError(changeRequestStatus(HOST, "r1", "APPROVED", fake.store)), 409, "ACTIVITY_FULL");
    expect(transition).not.toHaveBeenCalled();
    expect(fake.rows.get("r1")?.status).toBe("PENDING");
  });

  it("blocks approving when the activity status is FULL even if the count looks free (US-08 AC3)", async () => {
    fake = createFake([row("r1")], { status: "FULL" });
    expectHttpError(await catchError(changeRequestStatus(HOST, "r1", "APPROVED", fake.store)), 409, "ACTIVITY_FULL");
    expect(fake.rows.get("r1")?.status).toBe("PENDING");
  });

  it.each(["CANCELLED", "COMPLETED"] as const)(
    "answers 409 INVALID_STATE when the activity is %s (US-08 AC3)",
    async (status) => {
      fake = createFake([row("r1")], { status });
      expectHttpError(await catchError(changeRequestStatus(HOST, "r1", "APPROVED", fake.store)), 409, "INVALID_STATE");
      expect(fake.rows.get("r1")?.status).toBe("PENDING");
    },
  );

  it.each(["APPROVED", "DECLINED", "WITHDRAWN"] as const)(
    "answers 409 INVALID_STATE when the request is already %s (US-08 AC2)",
    async (status) => {
      fake = createFake([row("r1", { status })]);
      expectHttpError(await catchError(changeRequestStatus(HOST, "r1", "APPROVED", fake.store)), 409, "INVALID_STATE");
      expect(fake.rows.get("r1")?.status).toBe(status);
    },
  );

  it("answers 409 INVALID_STATE when the compare-and-set finds the row changed (approve vs withdraw race) (US-08 security)", async () => {
    vi.spyOn(fake.tx, "transitionRequest").mockResolvedValue(null);
    expectHttpError(await catchError(changeRequestStatus(HOST, "r1", "APPROVED", fake.store)), 409, "INVALID_STATE");
  });

  it("transitions with PENDING as the expected status (US-08 AC2)", async () => {
    const transition = vi.spyOn(fake.tx, "transitionRequest");
    await changeRequestStatus(HOST, "r1", "APPROVED", fake.store);
    expect(transition).toHaveBeenCalledWith("r1", "PENDING", "APPROVED");
  });
});

describe("changeRequestStatus: filling the last spot", () => {
  beforeEach(() => {
    fake = createFake([row("r1"), ...approvedRows(2)], { capacity: 4 });
  });

  it("flips the activity to FULL in the same transaction and reports it (US-08 AC4)", async () => {
    const markFull = vi.spyOn(fake.tx, "markActivityFull");
    const result = await changeRequestStatus(HOST, "r1", "APPROVED", fake.store);
    expect(markFull).toHaveBeenCalledWith("act1");
    expect(fake.transactionOptions).toHaveLength(1);
    expect(fake.activity.status).toBe("FULL");
    expect(result).toMatchObject({ status: "APPROVED", activity: { capacity: 4, spotsTaken: 4, status: "FULL" } });
  });

  it("does not mark the activity FULL while a spot is still free (US-08 AC4)", async () => {
    fake = createFake([row("r1")], { capacity: 4 });
    const markFull = vi.spyOn(fake.tx, "markActivityFull");
    await changeRequestStatus(HOST, "r1", "APPROVED", fake.store);
    expect(markFull).not.toHaveBeenCalled();
    expect(fake.activity.status).toBe("OPEN");
  });

  it("rolls the approval back and answers 409 INVALID_STATE when markActivityFull matched no row (US-08 AC4)", async () => {
    vi.spyOn(fake.tx, "markActivityFull").mockResolvedValue(false);
    expectHttpError(await catchError(changeRequestStatus(HOST, "r1", "APPROVED", fake.store)), 409, "INVALID_STATE");
    expect(fake.rows.get("r1")?.status).toBe("PENDING");
    expect(fake.approvedCount()).toBe(2);
    expect(fake.activity.status).toBe("OPEN");
  });

  it("rolls the approval back when markActivityFull throws, and rethrows the error (US-08 AC4)", async () => {
    const failure = new Error("connection reset");
    vi.spyOn(fake.tx, "markActivityFull").mockRejectedValue(failure);
    expect(await catchError(changeRequestStatus(HOST, "r1", "APPROVED", fake.store))).toBe(failure);
    expect(fake.rows.get("r1")?.status).toBe("PENDING");
    expect(fake.approvedCount()).toBe(2);
    expect(fake.activity.status).toBe("OPEN");
  });

  it("retries the whole transaction after a serialization failure and ends with one approval and FULL (US-08 AC4)", async () => {
    const original = fake.tx.markActivityFull.bind(fake.tx);
    const markFull = vi
      .spyOn(fake.tx, "markActivityFull")
      .mockRejectedValueOnce(serializationError())
      .mockImplementation(original);
    const result = await changeRequestStatus(HOST, "r1", "APPROVED", fake.store);
    expect(markFull).toHaveBeenCalledTimes(2);
    expect(fake.transactionOptions).toHaveLength(2);
    expect(fake.approvedCount()).toBe(3);
    expect(fake.rows.get("r1")?.status).toBe("APPROVED");
    expect(fake.activity.status).toBe("FULL");
    expect(result).toMatchObject({ activity: { spotsTaken: 4, status: "FULL" } });
  });

  it(`gives up with 409 CONCURRENT_UPDATE after ${MAX_SERIALIZATION_ATTEMPTS} serialization failures and commits nothing (US-08 security)`, async () => {
    vi.spyOn(fake.tx, "markActivityFull").mockRejectedValue(serializationError());
    expectHttpError(await catchError(changeRequestStatus(HOST, "r1", "APPROVED", fake.store)), 409, "CONCURRENT_UPDATE");
    expect(fake.transactionOptions).toHaveLength(MAX_SERIALIZATION_ATTEMPTS);
    expect(fake.rows.get("r1")?.status).toBe("PENDING");
    expect(fake.activity.status).toBe("OPEN");
  });

  // #11 review of PR #38: with @prisma/adapter-pg a Serializable conflict arrives as a
  // DriverAdapterError without `code`; the Postgres details are in `cause`.
  const adapterConflict = () =>
    Object.assign(new Error("TransactionWriteConflict"), {
      name: "DriverAdapterError",
      cause: {
        kind: "TransactionWriteConflict",
        originalCode: "40001",
        originalMessage: "could not serialize access due to read/write dependencies among transactions",
      },
    });

  it("retries the whole transaction after a pg adapter TransactionWriteConflict and ends with one approval and FULL (US-08 AC4, #11 review)", async () => {
    const original = fake.tx.markActivityFull.bind(fake.tx);
    const markFull = vi
      .spyOn(fake.tx, "markActivityFull")
      .mockRejectedValueOnce(adapterConflict())
      .mockImplementation(original);
    const result = await changeRequestStatus(HOST, "r1", "APPROVED", fake.store);
    expect(markFull).toHaveBeenCalledTimes(2);
    expect(fake.transactionOptions).toHaveLength(2);
    expect(fake.approvedCount()).toBe(3);
    expect(fake.rows.get("r1")?.status).toBe("APPROVED");
    expect(fake.activity.status).toBe("FULL");
    expect(result).toMatchObject({ activity: { spotsTaken: 4, status: "FULL" } });
  });

  it(`gives up with 409 CONCURRENT_UPDATE after ${MAX_SERIALIZATION_ATTEMPTS} pg adapter conflicts and commits nothing (US-08 security, #11 review)`, async () => {
    vi.spyOn(fake.tx, "markActivityFull").mockRejectedValue(adapterConflict());
    expectHttpError(await catchError(changeRequestStatus(HOST, "r1", "APPROVED", fake.store)), 409, "CONCURRENT_UPDATE");
    expect(fake.transactionOptions).toHaveLength(MAX_SERIALIZATION_ATTEMPTS);
    expect(fake.rows.get("r1")?.status).toBe("PENDING");
    expect(fake.activity.status).toBe("OPEN");
  });

  it("rethrows a non-retryable pg adapter error after one attempt instead of CONCURRENT_UPDATE (US-08 security, #11 review)", async () => {
    const failure = Object.assign(new Error("UniqueConstraintViolation"), {
      name: "DriverAdapterError",
      cause: { kind: "UniqueConstraintViolation", originalCode: "23505" },
    });
    vi.spyOn(fake.tx, "markActivityFull").mockRejectedValue(failure);
    const error = await catchError(changeRequestStatus(HOST, "r1", "APPROVED", fake.store));
    expect(error).toBe(failure);
    expect(error).not.toBeInstanceOf(HttpError);
    expect(fake.transactionOptions).toHaveLength(1);
    expect(fake.transactionOptions.every((o) => o.isolation === "Serializable")).toBe(true);
    expect(fake.rows.get("r1")?.status).toBe("PENDING");
    expect(fake.activity.status).toBe("OPEN");
  });
});

describe("changeRequestStatus: concurrent approvals", () => {
  it("lets exactly one of two approvals take the last spot and refuses the other with ACTIVITY_FULL (US-08 AC3, concurrency)", async () => {
    fake = createFake([row("r1"), row("r2"), ...approvedRows(2)], { capacity: 4 });
    const results = await Promise.allSettled([
      changeRequestStatus(HOST, "r1", "APPROVED", fake.store),
      changeRequestStatus(HOST, "r2", "APPROVED", fake.store),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(rejected).toHaveLength(1);
    expectHttpError(rejected[0]?.reason, 409, "ACTIVITY_FULL");
    expect(fake.approvedCount()).toBe(3);
    expect(1 + fake.approvedCount()).toBeLessThanOrEqual(fake.activity.capacity);
    expect(fake.activity.status).toBe("FULL");
  });

  it("lets exactly one of two approvals of the same request succeed (US-08 AC2, concurrency)", async () => {
    const results = await Promise.allSettled([
      changeRequestStatus(HOST, "r1", "APPROVED", fake.store),
      changeRequestStatus(HOST, "r1", "APPROVED", fake.store),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expectHttpError(rejected[0]?.reason, 409, "INVALID_STATE");
    expect(fake.approvedCount()).toBe(1);
  });
});

describe("changeRequestStatus: decline", () => {
  it("declines a pending request for the host in a ReadCommitted transaction (US-08 AC2)", async () => {
    const result = await changeRequestStatus(HOST, "r1", "DECLINED", fake.store);
    expect(result).toEqual({
      id: "r1",
      activityId: "act1",
      status: "DECLINED",
      message: "Hi from r1",
      createdAt: "2026-12-01T14:00:00.000Z",
      activity: { id: "act1", capacity: 4, spotsTaken: 1, status: "OPEN" },
    });
    expect(fake.transactionOptions).toEqual([{ isolation: "ReadCommitted" }]);
    expect(fake.rows.get("r1")?.status).toBe("DECLINED");
  });

  it("leaves the spot count unchanged (US-08 AC2)", async () => {
    fake = createFake([row("r1"), ...approvedRows(2)], { capacity: 6 });
    const result = await changeRequestStatus(HOST, "r1", "DECLINED", fake.store);
    expect(result).toMatchObject({ activity: { capacity: 6, spotsTaken: 3, status: "OPEN" } });
  });

  it("still declines when the activity is full and reports FULL (US-08 AC2)", async () => {
    fake = createFake([row("r1"), ...approvedRows(3)], { capacity: 4, status: "FULL" });
    const result = await changeRequestStatus(HOST, "r1", "DECLINED", fake.store);
    expect(result).toMatchObject({ status: "DECLINED", activity: { spotsTaken: 4, status: "FULL" } });
  });

  it("never touches the activity status on decline (US-08 AC2)", async () => {
    const markFull = vi.spyOn(fake.tx, "markActivityFull");
    await changeRequestStatus(HOST, "r1", "DECLINED", fake.store);
    expect(markFull).not.toHaveBeenCalled();
  });

  it("answers 403 to a user who is not the host and changes nothing (US-08 security)", async () => {
    expectHttpError(await catchError(changeRequestStatus({ id: "someone" }, "r1", "DECLINED", fake.store)), 403, "FORBIDDEN");
    expect(fake.rows.get("r1")?.status).toBe("PENDING");
  });

  it("answers 404 for a request that does not exist (US-08 AC2)", async () => {
    expectHttpError(await catchError(changeRequestStatus(HOST, "nope", "DECLINED", fake.store)), 404, "NOT_FOUND");
  });

  it.each(["APPROVED", "DECLINED", "WITHDRAWN"] as const)(
    "answers 409 INVALID_STATE when the request is already %s (US-08 AC2)",
    async (status) => {
      fake = createFake([row("r1", { status })]);
      expectHttpError(await catchError(changeRequestStatus(HOST, "r1", "DECLINED", fake.store)), 409, "INVALID_STATE");
      expect(fake.rows.get("r1")?.status).toBe(status);
    },
  );

  it("answers 409 INVALID_STATE when the compare-and-set finds the row changed (US-08 security)", async () => {
    vi.spyOn(fake.tx, "transitionRequest").mockResolvedValue(null);
    expectHttpError(await catchError(changeRequestStatus(HOST, "r1", "DECLINED", fake.store)), 409, "INVALID_STATE");
  });
});

describe("changeRequestStatus: withdraw is unchanged", () => {
  it("returns the plain request DTO without an activity key (US-08 regression guard)", async () => {
    const result = await withdrawRequest({ id: "u-r1" }, "r1", fake.store);
    expect(result).toEqual({
      id: "r1",
      activityId: "act1",
      status: "WITHDRAWN",
      message: "Hi from r1",
      createdAt: "2026-12-01T14:00:00.000Z",
    });
    expect(result).not.toHaveProperty("activity");
  });
});

describe("listRequestsForHost", () => {
  it("returns the activity summary and the pending requests with the requester's profile and message (US-08 AC1)", async () => {
    fake = createFake(
      [
        row("r1", { userId: "u1", message: "Can I join?", createdAt: new Date("2026-12-01T14:00:00.000Z") }),
        row("r2", { userId: "u2", message: null, createdAt: new Date("2026-12-01T15:00:00.000Z") }),
        ...approvedRows(1),
      ],
      { capacity: 6 },
    );
    const result = await listRequestsForHost(HOST, "act1", fake.store);
    expect(result).toEqual({
      activity: { id: "act1", title: "Pickup soccer", capacity: 6, status: "OPEN", spotsTaken: 2, spotsLeft: 4 },
      requests: [
        {
          id: "r1",
          message: "Can I join?",
          createdAt: "2026-12-01T14:00:00.000Z",
          requester: { id: "u1", name: "Name u1", major: "Computer Science", gradYear: 2027, interests: ["Chess"] },
        },
        {
          id: "r2",
          message: null,
          createdAt: "2026-12-01T15:00:00.000Z",
          requester: { id: "u2", name: "Name u2", major: "Computer Science", gradYear: 2027, interests: ["Chess"] },
        },
      ],
    });
  });

  it("lists the oldest request first (US-08 AC1)", async () => {
    fake = createFake([
      row("late", { createdAt: new Date("2026-12-01T16:00:00.000Z") }),
      row("early", { createdAt: new Date("2026-12-01T12:00:00.000Z") }),
    ]);
    const result = await listRequestsForHost(HOST, "act1", fake.store);
    expect(result.requests.map((r) => r.id)).toEqual(["early", "late"]);
  });

  it("lists only pending requests, not approved, declined or withdrawn ones (US-08 AC1)", async () => {
    fake = createFake([
      row("p1"),
      row("a1", { status: "APPROVED" }),
      row("d1", { status: "DECLINED" }),
      row("w1", { status: "WITHDRAWN" }),
    ]);
    const result = await listRequestsForHost(HOST, "act1", fake.store);
    expect(result.requests.map((r) => r.id)).toEqual(["p1"]);
  });

  it("returns an empty list for an activity with no pending requests (US-08 AC1)", async () => {
    fake = createFake([]);
    expect((await listRequestsForHost(HOST, "act1", fake.store)).requests).toEqual([]);
  });

  it("reports FULL with no spots left (US-08 AC4)", async () => {
    fake = createFake([row("r1"), ...approvedRows(3)], { capacity: 4, status: "FULL" });
    const result = await listRequestsForHost(HOST, "act1", fake.store);
    expect(result.activity).toMatchObject({ status: "FULL", spotsTaken: 4, spotsLeft: 0 });
  });

  it("reads in a ReadCommitted transaction (US-08 AC1)", async () => {
    await listRequestsForHost(HOST, "act1", fake.store);
    expect(fake.transactionOptions).toEqual([{ isolation: "ReadCommitted" }]);
  });

  it("answers 404 for an activity that does not exist (US-08 AC1)", async () => {
    expectHttpError(await catchError(listRequestsForHost(HOST, "nope", fake.store)), 404, "NOT_FOUND");
  });

  it.each(["OPEN", "FULL", "CANCELLED"] as const)(
    "answers 403 to a user who is not the host of a %s activity and reads no requests (US-08 security)",
    async (status) => {
      fake = createFake([row("r1")], { status });
      const list = vi.spyOn(fake.tx, "listPendingForActivity");
      expectHttpError(await catchError(listRequestsForHost({ id: "someone" }, "act1", fake.store)), 403, "FORBIDDEN");
      expect(list).not.toHaveBeenCalled();
    },
  );

  it("never returns email, passwordHash or other fields the store happens to include (US-08 security)", async () => {
    const leaky = {
      id: "r1",
      message: "hi",
      createdAt: new Date("2026-12-01T14:00:00.000Z"),
      userId: "u1",
      status: "PENDING",
      requester: {
        id: "u1",
        name: "Ada",
        major: "Math",
        gradYear: 2027,
        interests: ["Chess"],
        email: "ada@northeastern.edu",
        passwordHash: "$2a$10$secret",
      },
    } as unknown as HostRequestItem;
    vi.spyOn(fake.tx, "listPendingForActivity").mockResolvedValue([leaky]);
    const result = await listRequestsForHost(HOST, "act1", fake.store);
    const text = JSON.stringify(result);
    expect(text).not.toContain("email");
    expect(text).not.toContain("passwordHash");
    expect(text).not.toContain("ada@northeastern.edu");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("userId");
    expect(result.requests[0]).toEqual({
      id: "r1",
      message: "hi",
      createdAt: "2026-12-01T14:00:00.000Z",
      requester: { id: "u1", name: "Ada", major: "Math", gradYear: 2027, interests: ["Chess"] },
    });
  });
});
