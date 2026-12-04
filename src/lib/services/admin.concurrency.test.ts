// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import type { CurrentUser } from "@/lib/auth/session";
import type {
  AdminStore,
  AdminTx,
  ModerationActivity,
  ModerationReport,
  ModerationUser,
} from "@/lib/services/admin-store";
import { MAX_SERIALIZATION_ATTEMPTS } from "@/lib/services/join-request-policy";
import { resolveReport } from "@/lib/services/admin";

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => ({ findById: async () => null }) }));
vi.mock("@/lib/services/admin-store", () => ({ getAdminStore: () => fake.store }));

// Test double, not production code. An in-memory store that emulates what Postgres gives the
// service:
// - each transaction writes to its own pending copy; the writes are committed only when the
//   callback resolves, and discarded (rolled back) when it throws;
// - reads see committed data plus the transaction's own writes (Read Committed);
// - compare-and-set updates take a row lock held until the transaction ends, and re-check the
//   latest committed row once they get it, like UPDATE ... WHERE status = ... does;
// - commits can be made to fail with Prisma's serialization error P2034, or with any other error
//   (e.g. the pg adapter's DriverAdapterError, #39 review).
// Every operation yields to the event loop first, so concurrent calls really interleave.
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

type ReportRow = ModerationReport & { resolvedById: string | null };
type Tables = {
  reports: Map<string, ReportRow>;
  activities: Map<string, ModerationActivity>;
  users: Map<string, ModerationUser>;
};
type Isolation = Parameters<AdminStore["transaction"]>[1];

function emptyTables(): Tables {
  return { reports: new Map(), activities: new Map(), users: new Map() };
}

type Fake = {
  store: AdminStore;
  committed: Tables;
  transactionOptions: Isolation[];
  stats: { commits: number; rollbacks: number };
  failNextCommits: (count: number, makeError?: () => Error) => void;
  // Runs once at the start of the next tx.resolveReport, to let "another admin" commit first.
  beforeNextResolve: (hook: () => void) => void;
};

function createFake(seed: { reports?: ReportRow[]; activities?: ModerationActivity[]; users?: ModerationUser[] }): Fake {
  const committed: Tables = {
    reports: new Map((seed.reports ?? []).map((r) => [r.id, { ...r }])),
    activities: new Map((seed.activities ?? []).map((a) => [a.id, { ...a }])),
    users: new Map((seed.users ?? []).map((u) => [u.id, { ...u }])),
  };
  const locks = new Map<string, Promise<void>>();
  const transactionOptions: Isolation[] = [];
  const stats = { commits: 0, rollbacks: 0 };
  let pendingCommitFailures = 0;
  let makeCommitError: () => Error = () =>
    Object.assign(new Error("could not serialize access"), { code: "P2034" });
  let resolveHook: (() => void) | null = null;

  function makeTx(writes: Tables, owned: Map<string, () => void>): AdminTx {
    async function lock(key: string) {
      if (owned.has(key)) return;
      for (let held = locks.get(key); held; held = locks.get(key)) await held;
      let release: () => void = () => {};
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      locks.set(key, released);
      owned.set(key, () => {
        locks.delete(key);
        release();
      });
    }
    const report = (id: string) => writes.reports.get(id) ?? committed.reports.get(id);
    const activity = (id: string) => writes.activities.get(id) ?? committed.activities.get(id);
    const user = (id: string) => writes.users.get(id) ?? committed.users.get(id);

    return {
      async findReport(id) {
        await tick();
        const row = report(id);
        return row ? { id: row.id, targetType: row.targetType, targetId: row.targetId, status: row.status } : null;
      },
      async resolveReport(id, status, resolvedById) {
        await tick();
        if (resolveHook) {
          const hook = resolveHook;
          resolveHook = null;
          hook();
        }
        await lock(`report:${id}`);
        const row = report(id);
        if (!row || row.status !== "OPEN") return false;
        writes.reports.set(id, { ...row, status, resolvedById });
        return true;
      },
      async findActivity(id) {
        await tick();
        const row = activity(id);
        return row ? { ...row } : null;
      },
      async cancelActivity(id) {
        await tick();
        await lock(`activity:${id}`);
        const row = activity(id);
        if (!row || (row.status !== "OPEN" && row.status !== "FULL")) return false;
        writes.activities.set(id, { ...row, status: "CANCELLED" });
        return true;
      },
      async findUser(id) {
        await tick();
        const row = user(id);
        return row ? { ...row } : null;
      },
      async setUserStatus(id, from, to) {
        await tick();
        await lock(`user:${id}`);
        const row = user(id);
        if (!row || row.status !== from || row.role !== "USER") return false;
        writes.users.set(id, { ...row, status: to });
        return true;
      },
    };
  }

  const store: AdminStore = {
    async transaction(fn, options) {
      transactionOptions.push(options);
      const writes = emptyTables();
      const owned = new Map<string, () => void>();
      try {
        const result = await fn(makeTx(writes, owned));
        await tick();
        if (pendingCommitFailures > 0) {
          pendingCommitFailures -= 1;
          throw makeCommitError();
        }
        for (const [id, row] of writes.reports) committed.reports.set(id, row);
        for (const [id, row] of writes.activities) committed.activities.set(id, row);
        for (const [id, row] of writes.users) committed.users.set(id, row);
        stats.commits += 1;
        return result;
      } catch (error) {
        stats.rollbacks += 1;
        throw error;
      } finally {
        for (const release of owned.values()) release();
      }
    },
    listOpenReports: async () => [],
    getStats: async () => ({ totalUsers: 0, activitiesThisWeek: 0, openReports: 0, suspendedUsers: 0 }),
  };

  return {
    store,
    committed,
    transactionOptions,
    stats,
    failNextCommits: (count, makeError) => {
      pendingCommitFailures = count;
      if (makeError) makeCommitError = makeError;
    },
    beforeNextResolve: (hook) => {
      resolveHook = hook;
    },
  };
}

const ADMIN: CurrentUser = { id: "admin1", name: "Avery", email: "avery@northeastern.edu", role: "ADMIN" };
const OTHER_ADMIN: CurrentUser = { id: "admin2", name: "Blair", email: "blair@northeastern.edu", role: "ADMIN" };

function report(overrides: Partial<ReportRow>): ReportRow {
  return { id: "rep1", targetType: "ACTIVITY", targetId: "act1", status: "OPEN", resolvedById: null, ...overrides };
}

const SEED = {
  reports: [
    report({ id: "rep1" }),
    report({ id: "rep2" }), // sibling on the same activity, from another reporter
    report({ id: "rep3", targetType: "USER", targetId: "u9" }),
    report({ id: "rep4", targetType: "USER", targetId: "u9" }), // sibling on the same user
  ],
  activities: [{ id: "act1", status: "OPEN" as const }],
  users: [{ id: "u9", role: "USER" as const, status: "ACTIVE" as const }],
};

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

let fake: Fake;
beforeEach(() => {
  fake = createFake(SEED);
});

describe("resolveReport: rollback (US-13 AC3)", () => {
  it("rolls back the activity cancel when another admin resolved the report first (US-13 AC3, rollback)", async () => {
    fake.beforeNextResolve(() => {
      fake.committed.reports.set("rep1", report({ id: "rep1", status: "DISMISSED", resolvedById: "admin2" }));
    });
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" })), 409, "INVALID_STATE");
    expect(fake.committed.activities.get("act1")?.status).toBe("OPEN");
    expect(fake.committed.reports.get("rep1")).toMatchObject({ status: "DISMISSED", resolvedById: "admin2" });
    expect(fake.stats).toEqual({ commits: 0, rollbacks: 1 });
  });

  it("rolls back the suspension when another admin resolved the report first (US-13 AC3, rollback)", async () => {
    fake.beforeNextResolve(() => {
      fake.committed.reports.set("rep3", report({ id: "rep3", targetType: "USER", targetId: "u9", status: "DISMISSED" }));
    });
    expectHttpError(await catchError(resolveReport(ADMIN, "rep3", { action: "SUSPEND_USER" })), 409, "INVALID_STATE");
    expect(fake.committed.users.get("u9")?.status).toBe("ACTIVE");
    expect(fake.stats).toEqual({ commits: 0, rollbacks: 1 });
  });
});

describe("resolveReport: concurrent moderation (US-13 AC3)", () => {
  it("lets exactly one of two simultaneous dismissals of the same report succeed (US-13 AC3, concurrency)", async () => {
    const results = await Promise.allSettled([
      resolveReport(ADMIN, "rep1", { action: "DISMISS" }),
      resolveReport(OTHER_ADMIN, "rep1", { action: "DISMISS" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(rejected).toHaveLength(1);
    expectHttpError(rejected[0]?.reason, 409, "INVALID_STATE");
    expect(fake.committed.reports.get("rep1")?.status).toBe("DISMISSED");
  });

  it("lets exactly one of a dismiss and a remove on the same report win, and keeps the activity consistent (US-13 AC3, concurrency)", async () => {
    const results = await Promise.allSettled([
      resolveReport(ADMIN, "rep1", { action: "DISMISS" }),
      resolveReport(OTHER_ADMIN, "rep1", { action: "REMOVE_ACTIVITY" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expectHttpError(rejected[0]?.reason, 409, "INVALID_STATE");

    const finalReport = fake.committed.reports.get("rep1");
    const finalActivity = fake.committed.activities.get("act1");
    if (finalReport?.status === "DISMISSED") {
      expect(finalActivity?.status).toBe("OPEN");
    } else {
      expect(finalReport?.status).toBe("ACTIONED");
      expect(finalActivity?.status).toBe("CANCELLED");
    }
  });

  it("lets exactly one of two simultaneous removals of the same report succeed and cancels once (US-13 AC3, concurrency)", async () => {
    const results = await Promise.allSettled([
      resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" }),
      resolveReport(OTHER_ADMIN, "rep1", { action: "REMOVE_ACTIVITY" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(fake.committed.reports.get("rep1")?.status).toBe("ACTIONED");
    expect(fake.committed.activities.get("act1")?.status).toBe("CANCELLED");
  });
});

describe("resolveReport: duplicate resolution (US-13 AC3)", () => {
  it("answers 409 INVALID_STATE when the same report is dismissed twice (US-13 AC3, duplicate resolution)", async () => {
    await resolveReport(ADMIN, "rep1", { action: "DISMISS" });
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "DISMISS" })), 409, "INVALID_STATE");
    expect(fake.committed.reports.get("rep1")).toMatchObject({ status: "DISMISSED", resolvedById: "admin1" });
  });

  it.each(["DISMISS", "REMOVE_ACTIVITY"] as const)(
    "answers 409 INVALID_STATE for %s on an ACTIONED report and changes nothing (US-13 AC3, duplicate resolution)",
    async (action) => {
      fake = createFake({ ...SEED, reports: [report({ id: "rep1", status: "ACTIONED", resolvedById: "admin2" })] });
      expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action })), 409, "INVALID_STATE");
      expect(fake.committed.reports.get("rep1")).toMatchObject({ status: "ACTIONED", resolvedById: "admin2" });
      expect(fake.committed.activities.get("act1")?.status).toBe("OPEN");
    },
  );

  it("answers 409 INVALID_STATE for SUSPEND_USER on a DISMISSED report and leaves the user active (US-13 AC3, duplicate resolution)", async () => {
    fake = createFake({ ...SEED, reports: [report({ id: "rep3", targetType: "USER", targetId: "u9", status: "DISMISSED" })] });
    expectHttpError(await catchError(resolveReport(ADMIN, "rep3", { action: "SUSPEND_USER" })), 409, "INVALID_STATE");
    expect(fake.committed.users.get("u9")?.status).toBe("ACTIVE");
  });
});

describe("resolveReport: serialization retries (US-13 AC3)", () => {
  it("retries REMOVE_ACTIVITY after a P2034 failure and succeeds on the second attempt (US-13 AC3)", async () => {
    fake.failNextCommits(1);
    expect(await resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" })).toMatchObject({ status: "ACTIONED" });
    expect(fake.transactionOptions).toEqual([{ isolation: "Serializable" }, { isolation: "Serializable" }]);
    expect(fake.committed.activities.get("act1")?.status).toBe("CANCELLED");
    expect(fake.committed.reports.get("rep1")).toMatchObject({ status: "ACTIONED", resolvedById: "admin1" });
    expect(fake.stats).toEqual({ commits: 1, rollbacks: 1 });
  });

  it(`gives up with 409 CONCURRENT_UPDATE after ${MAX_SERIALIZATION_ATTEMPTS} P2034 failures and commits nothing (US-13 AC3)`, async () => {
    fake.failNextCommits(MAX_SERIALIZATION_ATTEMPTS);
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" })), 409, "CONCURRENT_UPDATE");
    expect(fake.transactionOptions).toHaveLength(MAX_SERIALIZATION_ATTEMPTS);
    expect(fake.committed.activities.get("act1")?.status).toBe("OPEN");
    expect(fake.committed.reports.get("rep1")?.status).toBe("OPEN");
  });

  it("does not retry DISMISS after a P2034 failure (US-13 AC3)", async () => {
    fake.failNextCommits(1);
    const error = await catchError(resolveReport(ADMIN, "rep1", { action: "DISMISS" }));
    expect(error).toBeDefined();
    expect(fake.transactionOptions).toEqual([{ isolation: "ReadCommitted" }]);
    expect(fake.committed.reports.get("rep1")?.status).toBe("OPEN");
  });

  it("does not retry a non-serialization error (US-13 AC3)", async () => {
    fake.beforeNextResolve(() => {
      fake.committed.reports.set("rep1", report({ id: "rep1", status: "DISMISSED" }));
    });
    await catchError(resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" }));
    expect(fake.transactionOptions).toHaveLength(1);
  });
});

// #39 review: with @prisma/adapter-pg a Serializable conflict is a DriverAdapterError with no
// `code`; the Postgres details are in `cause` (seen on Postgres 16 + Prisma 7.10.1 in the #38 review).
const adapterConflict = () =>
  Object.assign(new Error("TransactionWriteConflict"), {
    name: "DriverAdapterError",
    cause: {
      kind: "TransactionWriteConflict",
      originalCode: "40001",
      originalMessage: "could not serialize access due to read/write dependencies among transactions",
    },
  });
const adapterUniqueViolation = () =>
  Object.assign(new Error("UniqueConstraintViolation"), {
    name: "DriverAdapterError",
    cause: { kind: "UniqueConstraintViolation", originalCode: "23505" },
  });

describe("resolveReport: pg adapter serialization conflicts (US-13 AC3, #39 review)", () => {
  it("retries REMOVE_ACTIVITY after an adapter TransactionWriteConflict and succeeds on the second attempt", async () => {
    fake.failNextCommits(1, adapterConflict);
    expect(await resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" })).toMatchObject({ status: "ACTIONED" });
    expect(fake.transactionOptions).toEqual([{ isolation: "Serializable" }, { isolation: "Serializable" }]);
    expect(fake.committed.activities.get("act1")?.status).toBe("CANCELLED");
    expect(fake.committed.reports.get("rep1")).toMatchObject({ status: "ACTIONED", resolvedById: "admin1" });
    expect(fake.stats).toEqual({ commits: 1, rollbacks: 1 });
  });

  it(`gives up with 409 CONCURRENT_UPDATE after ${MAX_SERIALIZATION_ATTEMPTS} adapter conflicts and commits nothing`, async () => {
    fake.failNextCommits(MAX_SERIALIZATION_ATTEMPTS, adapterConflict);
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" })), 409, "CONCURRENT_UPDATE");
    expect(fake.transactionOptions).toHaveLength(MAX_SERIALIZATION_ATTEMPTS);
    expect(fake.committed.activities.get("act1")?.status).toBe("OPEN");
    expect(fake.committed.reports.get("rep1")?.status).toBe("OPEN");
  });

  it("rethrows a non-retryable adapter error after one attempt, not as CONCURRENT_UPDATE, and commits nothing", async () => {
    const failure = adapterUniqueViolation();
    fake.failNextCommits(1, () => failure);
    expect(await catchError(resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" }))).toBe(failure);
    expect(fake.transactionOptions).toEqual([{ isolation: "Serializable" }]);
    expect(fake.committed.activities.get("act1")?.status).toBe("OPEN");
    expect(fake.committed.reports.get("rep1")?.status).toBe("OPEN");
  });

  it("does not retry DISMISS (Read Committed) after an adapter conflict", async () => {
    const failure = adapterConflict();
    fake.failNextCommits(1, () => failure);
    expect(await catchError(resolveReport(ADMIN, "rep1", { action: "DISMISS" }))).toBe(failure);
    expect(fake.transactionOptions).toEqual([{ isolation: "ReadCommitted" }]);
    expect(fake.committed.reports.get("rep1")?.status).toBe("OPEN");
  });
});

describe("resolveReport: sibling reports (US-13 AC3)", () => {
  it("leaves another open report on the same activity untouched when removing it (US-13 AC3)", async () => {
    await resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" });
    expect(fake.committed.reports.get("rep1")?.status).toBe("ACTIONED");
    expect(fake.committed.reports.get("rep2")).toMatchObject({ status: "OPEN", resolvedById: null });
  });

  it("leaves another open report on the same user untouched when suspending them (US-13 AC3)", async () => {
    await resolveReport(ADMIN, "rep3", { action: "SUSPEND_USER" });
    expect(fake.committed.users.get("u9")?.status).toBe("SUSPENDED");
    expect(fake.committed.reports.get("rep3")?.status).toBe("ACTIONED");
    expect(fake.committed.reports.get("rep4")).toMatchObject({ status: "OPEN", resolvedById: null });
  });

  it("lets a sibling report be resolved later, without cancelling the activity again (US-13 AC3)", async () => {
    await resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" });
    expect(await resolveReport(ADMIN, "rep2", { action: "REMOVE_ACTIVITY" })).toMatchObject({ status: "ACTIONED" });
    expect(fake.committed.activities.get("act1")?.status).toBe("CANCELLED");
  });

  it("never opens a transaction without an explicit isolation option (concurrency)", async () => {
    await resolveReport(ADMIN, "rep1", { action: "DISMISS" });
    await resolveReport(ADMIN, "rep3", { action: "SUSPEND_USER" });
    await resolveReport(ADMIN, "rep2", { action: "REMOVE_ACTIVITY" });
    for (const options of fake.transactionOptions) {
      expect(["ReadCommitted", "RepeatableRead", "Serializable"]).toContain(options.isolation);
    }
  });
});
