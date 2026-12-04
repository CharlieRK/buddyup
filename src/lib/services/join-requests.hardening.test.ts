// @vitest-environment node
import { describe, expect, it } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import type {
  ActivityForJoin,
  JoinRequestRecord,
  JoinRequestStore,
  JoinRequestTx,
  TransactionOptions,
} from "@/lib/services/join-request-store";
import { MAX_PENDING_REQUESTS, MAX_SERIALIZATION_ATTEMPTS } from "@/lib/services/join-request-policy";
import { requestToJoin } from "@/lib/services/join-requests";

// Hardening of #10 (security review): a per-user cap of 20 PENDING requests, enforced atomically
// with the write, and reopening keeps the original createdAt.
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const ORIGINAL = new Date("2026-11-01T10:00:00.000Z");

function activity(id: string, overrides: Partial<ActivityForJoin> = {}): ActivityForJoin {
  return { id, hostId: "host", hostName: "Hana", title: id, capacity: 10, status: "OPEN", approvedCount: 0, ...overrides };
}

type Fake = {
  store: JoinRequestStore;
  rows: JoinRequestRecord[];
  options: TransactionOptions[];
  attempts: () => number;
};

// Test double: emulates Serializable isolation the way Postgres reports it. A transaction that
// READ the pending count and then WRITES fails with P2034 when another transaction committed a
// write after it started.
function createFake(rows: JoinRequestRecord[], activities: ActivityForJoin[], mode: "serializable" | "none" = "serializable"): Fake {
  let version = 0;
  let attempts = 0;
  const options: TransactionOptions[] = [];
  let nextId = 1000;

  const store: JoinRequestStore = {
    listForUser: async () => [],
    async transaction(fn, opts) {
      options.push(opts);
      attempts += 1;
      const startVersion = version;
      let readCount = false;
      let wrote = false;
      const pending: Array<() => void> = [];
      const tx: JoinRequestTx = {
        async getActivityForJoin(id) {
          await tick();
          const found = activities.find((a) => a.id === id);
          return found ? { ...found } : null;
        },
        async findRequest(activityId, userId) {
          await tick();
          return rows.find((r) => r.activityId === activityId && r.userId === userId) ?? null;
        },
        async findRequestWithActivity() {
          return null;
        },
        async markActivityFull() {
          return false;
        },
        async listPendingForActivity() {
          return [];
        },
        async countPendingRequests(userId) {
          await tick();
          readCount = true;
          return rows.filter((r) => r.userId === userId && r.status === "PENDING").length;
        },
        async createRequest(data) {
          await tick();
          wrote = true;
          const row: JoinRequestRecord = { id: `r${nextId++}`, ...data, status: "PENDING", createdAt: new Date() };
          pending.push(() => rows.push(row));
          return row;
        },
        async reopenWithdrawnRequest(id, message) {
          await tick();
          wrote = true;
          const row = rows.find((r) => r.id === id);
          if (!row || row.status !== "WITHDRAWN") return null;
          const updated = { ...row, status: "PENDING" as const, message };
          pending.push(() => Object.assign(row, updated));
          return updated;
        },
        async transitionRequest() {
          return null;
        },
      };
      const result = await fn(tx);
      await tick();
      if (opts.isolation === "Serializable" && mode === "serializable" && readCount && wrote && version !== startVersion) {
        throw Object.assign(new Error("serialization failure"), { code: "P2034" });
      }
      pending.forEach((commit) => commit());
      if (wrote) version += 1;
      return result;
    },
  };
  return { store, rows, options, attempts: () => attempts };
}

function pendingRows(count: number, userId = "u1"): JoinRequestRecord[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    activityId: `old${i}`,
    userId,
    message: null,
    status: "PENDING" as const,
    createdAt: ORIGINAL,
  }));
}

// #11 review of PR #38: how @prisma/adapter-pg reports a Serializable conflict (no `code`).
function adapterConflict(): Error {
  return Object.assign(new Error("TransactionWriteConflict"), {
    name: "DriverAdapterError",
    cause: {
      kind: "TransactionWriteConflict",
      originalCode: "40001",
      originalMessage: "could not serialize access due to read/write dependencies among transactions",
    },
  });
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("pending request cap (US-07, security)", () => {
  it("allows the 20th pending request", async () => {
    const fake = createFake(pendingRows(MAX_PENDING_REQUESTS - 1), [activity("new")]);
    await expect(requestToJoin({ id: "u1" }, "new", {}, fake.store)).resolves.toMatchObject({ status: "PENDING" });
  });

  it("rejects the 21st pending request with 409 PENDING_LIMIT and a clear message", async () => {
    const fake = createFake(pendingRows(MAX_PENDING_REQUESTS), [activity("new")]);
    const error = await rejection(requestToJoin({ id: "u1" }, "new", {}, fake.store));
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 409, code: "PENDING_LIMIT" });
    expect((error as HttpError).message).toMatch(/20 pending requests/);
    expect(fake.rows).toHaveLength(MAX_PENDING_REQUESTS);
  });

  it("counts only the user's own PENDING requests, not other users' or withdrawn ones (ownership)", async () => {
    const rows = [...pendingRows(MAX_PENDING_REQUESTS, "someone-else"), ...pendingRows(5).map((r) => ({ ...r, id: `w${r.id}`, status: "WITHDRAWN" as const }))];
    const fake = createFake(rows, [activity("new")]);
    await expect(requestToJoin({ id: "u1" }, "new", {}, fake.store)).resolves.toMatchObject({ status: "PENDING" });
  });

  it("applies the cap when reopening a WITHDRAWN request too", async () => {
    const withdrawn: JoinRequestRecord = { id: "w1", activityId: "new", userId: "u1", message: null, status: "WITHDRAWN", createdAt: ORIGINAL };
    const fake = createFake([...pendingRows(MAX_PENDING_REQUESTS), withdrawn], [activity("new")]);
    expect(await rejection(requestToJoin({ id: "u1" }, "new", {}, fake.store))).toMatchObject({ code: "PENDING_LIMIT" });
    expect(fake.rows.find((r) => r.id === "w1")?.status).toBe("WITHDRAWN");
  });

  it("checks the closed and full state before the cap so the user sees the real reason", async () => {
    const fake = createFake(pendingRows(MAX_PENDING_REQUESTS), [activity("new", { status: "CANCELLED" })]);
    expect(await rejection(requestToJoin({ id: "u1" }, "new", {}, fake.store))).toMatchObject({ code: "INVALID_STATE" });
  });
});

describe("atomic cap enforcement (concurrency)", () => {
  it("runs request creation under Serializable isolation (count and insert are one decision)", async () => {
    const fake = createFake([], [activity("new")]);
    await requestToJoin({ id: "u1" }, "new", {}, fake.store);
    expect(fake.options.every((o) => o.isolation === "Serializable")).toBe(true);
  });

  it("lets only one of two simultaneous requests through at 19 pending (no 21st request)", async () => {
    const fake = createFake(pendingRows(MAX_PENDING_REQUESTS - 1), [activity("a"), activity("b")]);
    const results = await Promise.allSettled([
      requestToJoin({ id: "u1" }, "a", {}, fake.store),
      requestToJoin({ id: "u1" }, "b", {}, fake.store),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected");
    expect(rejected?.status === "rejected" && rejected.reason).toMatchObject({ status: 409, code: "PENDING_LIMIT" });
    expect(fake.rows.filter((r) => r.userId === "u1" && r.status === "PENDING")).toHaveLength(MAX_PENDING_REQUESTS);
  });

  it("retries a serialization failure (P2034) and then succeeds", async () => {
    const fake = createFake([], [activity("a"), activity("b")]);
    const results = await Promise.allSettled([
      requestToJoin({ id: "u1" }, "a", {}, fake.store),
      requestToJoin({ id: "u1" }, "b", {}, fake.store),
    ]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
    expect(fake.rows).toHaveLength(2);
    expect(fake.attempts()).toBeGreaterThan(2);
  });

  it("stops after a bounded number of attempts with 409 CONCURRENT_UPDATE", async () => {
    let calls = 0;
    const store: JoinRequestStore = {
      listForUser: async () => [],
      transaction: async () => {
        calls += 1;
        throw Object.assign(new Error("serialization failure"), { code: "P2034" });
      },
    };
    const error = await rejection(requestToJoin({ id: "u1" }, "a", {}, store));
    expect(error).toMatchObject({ status: 409, code: "CONCURRENT_UPDATE" });
    expect(calls).toBe(MAX_SERIALIZATION_ATTEMPTS);
  });

  it("stops after a bounded number of pg adapter TransactionWriteConflict errors with 409 CONCURRENT_UPDATE (#11 review)", async () => {
    let calls = 0;
    const store: JoinRequestStore = {
      listForUser: async () => [],
      transaction: async () => {
        calls += 1;
        throw adapterConflict();
      },
    };
    const error = await rejection(requestToJoin({ id: "u1" }, "a", {}, store));
    expect(error).toMatchObject({ status: 409, code: "CONCURRENT_UPDATE" });
    expect(calls).toBe(MAX_SERIALIZATION_ATTEMPTS);
  });

  it("retries a pg adapter TransactionWriteConflict and then succeeds (#11 review)", async () => {
    const fake = createFake([], [activity("a")]);
    let calls = 0;
    const store: JoinRequestStore = {
      listForUser: fake.store.listForUser,
      transaction: (fn, opts) => {
        calls += 1;
        if (calls === 1) return Promise.reject(adapterConflict());
        return fake.store.transaction(fn, opts);
      },
    };
    const dto = await requestToJoin({ id: "u1" }, "a", { message: "hi" }, store);
    expect(dto).toMatchObject({ activityId: "a", status: "PENDING", message: "hi" });
    expect(calls).toBe(2);
    expect(fake.rows).toHaveLength(1);
    expect(fake.rows[0]).toMatchObject({ activityId: "a", userId: "u1", status: "PENDING" });
  });

  it("does not retry other errors", async () => {
    let calls = 0;
    const boom = new Error("db down");
    const store: JoinRequestStore = {
      listForUser: async () => [],
      transaction: async () => {
        calls += 1;
        throw boom;
      },
    };
    expect(await rejection(requestToJoin({ id: "u1" }, "a", {}, store))).toBe(boom);
    expect(calls).toBe(1);
  });

  it("rechecks the activity state inside the same transaction, so a cancellation wins (concurrency)", async () => {
    const acts = [activity("a")];
    const fake = createFake([], acts);
    // The activity is cancelled after the request starts but before it reads the activity.
    const promise = requestToJoin({ id: "u1" }, "a", {}, fake.store);
    acts[0] = activity("a", { status: "CANCELLED" });
    expect(await rejection(promise)).toMatchObject({ code: "INVALID_STATE" });
    expect(fake.rows).toHaveLength(0);
  });
});

describe("reopening keeps the original createdAt (US-07)", () => {
  it("returns the original createdAt for a reopened request", async () => {
    const withdrawn: JoinRequestRecord = { id: "w1", activityId: "a", userId: "u1", message: null, status: "WITHDRAWN", createdAt: ORIGINAL };
    const fake = createFake([withdrawn], [activity("a")]);
    const dto = await requestToJoin({ id: "u1" }, "a", { message: "again" }, fake.store);
    expect(dto).toMatchObject({ id: "w1", status: "PENDING", message: "again", createdAt: ORIGINAL.toISOString() });
  });
});
