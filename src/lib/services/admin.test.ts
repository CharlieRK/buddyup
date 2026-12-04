// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import type { CurrentUser } from "@/lib/auth/session";
import type { AdminStore, AdminTx, OpenReportRow } from "@/lib/services/admin-store";
import { getAdminStats, listOpenReports, resolveReport, setUserStatus } from "@/lib/services/admin";

// The service may import assertAdmin from the session module; keep Auth.js and the user store out.
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => ({ findById: async () => null }) }));

const findReport = vi.fn<AdminTx["findReport"]>();
const resolveReportTx = vi.fn<AdminTx["resolveReport"]>();
const findActivity = vi.fn<AdminTx["findActivity"]>();
const cancelActivity = vi.fn<AdminTx["cancelActivity"]>();
const findUser = vi.fn<AdminTx["findUser"]>();
const setUserStatusTx = vi.fn<AdminTx["setUserStatus"]>();
const tx: AdminTx = {
  findReport,
  resolveReport: resolveReportTx,
  findActivity,
  cancelActivity,
  findUser,
  setUserStatus: setUserStatusTx,
};

type Isolation = Parameters<AdminStore["transaction"]>[1];
const transactionOptions: Isolation[] = [];
// Errors that escaped a transaction callback: the real store rolls those transactions back.
const rolledBack: unknown[] = [];
const listOpenReportsStore = vi.fn<AdminStore["listOpenReports"]>();
const getStats = vi.fn<AdminStore["getStats"]>();
const store: AdminStore = {
  transaction: async (fn, options) => {
    transactionOptions.push(options);
    try {
      return await fn(tx);
    } catch (error) {
      rolledBack.push(error);
      throw error;
    }
  },
  listOpenReports: listOpenReportsStore,
  getStats,
};
const getAdminStore = vi.fn(() => store);
vi.mock("@/lib/services/admin-store", () => ({ getAdminStore: () => getAdminStore() }));

const ADMIN: CurrentUser = { id: "admin1", name: "Avery", email: "avery@northeastern.edu", role: "ADMIN" };
const STUDENT: CurrentUser = { id: "u1", name: "Sam", email: "sam@northeastern.edu", role: "USER" };

const ALL_MOCKS = [
  findReport,
  resolveReportTx,
  findActivity,
  cancelActivity,
  findUser,
  setUserStatusTx,
  listOpenReportsStore,
  getStats,
  getAdminStore,
];

function reportRow(overrides: Partial<OpenReportRow> = {}): OpenReportRow {
  return {
    id: "rep1",
    targetType: "ACTIVITY",
    targetId: "act1",
    reason: "SPAM",
    details: "Posts ads",
    createdAt: new Date("2026-11-30T12:00:00.000Z"),
    reporter: { id: "u2", name: "Ada" },
    targetLabel: "Pickup soccer",
    ...overrides,
  };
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

function expectNoWrites() {
  expect(cancelActivity).not.toHaveBeenCalled();
  expect(setUserStatusTx).not.toHaveBeenCalled();
  expect(resolveReportTx).not.toHaveBeenCalled();
}

beforeEach(() => {
  for (const mock of ALL_MOCKS) mock.mockReset();
  getAdminStore.mockImplementation(() => store);
  transactionOptions.length = 0;
  rolledBack.length = 0;
  findReport.mockResolvedValue({ id: "rep1", targetType: "ACTIVITY", targetId: "act1", status: "OPEN" });
  resolveReportTx.mockResolvedValue(true);
  findActivity.mockResolvedValue({ id: "act1", status: "OPEN" });
  cancelActivity.mockResolvedValue(true);
  findUser.mockResolvedValue({ id: "u9", role: "USER", status: "ACTIVE" });
  setUserStatusTx.mockResolvedValue(true);
  listOpenReportsStore.mockResolvedValue([]);
  getStats.mockResolvedValue({ totalUsers: 0, activitiesThisWeek: 0, openReports: 0, suspendedUsers: 0 });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("admin services: only admins (US-13 AC1)", () => {
  const callers: Array<[string, (user: CurrentUser | null) => Promise<unknown>]> = [
    ["listOpenReports", (user) => listOpenReports(user)],
    ["getAdminStats", (user) => getAdminStats(user)],
    ["resolveReport", (user) => resolveReport(user, "rep1", { action: "DISMISS" })],
    ["setUserStatus", (user) => setUserStatus(user, "u9", { status: "SUSPENDED" })],
  ];

  it.each(callers)("%s answers 401 UNAUTHENTICATED for no user and never touches the store (US-13 AC1)", async (_name, call) => {
    expectHttpError(await catchError(call(null)), 401, "UNAUTHENTICATED");
    expect(getAdminStore).not.toHaveBeenCalled();
    expect(findReport).not.toHaveBeenCalled();
    expect(findUser).not.toHaveBeenCalled();
  });

  it.each(callers)("%s answers 403 FORBIDDEN for a USER and never touches the store (US-13 AC1)", async (_name, call) => {
    expectHttpError(await catchError(call(STUDENT)), 403, "FORBIDDEN");
    expect(getAdminStore).not.toHaveBeenCalled();
    expect(transactionOptions).toEqual([]);
    expect(listOpenReportsStore).not.toHaveBeenCalled();
    expect(getStats).not.toHaveBeenCalled();
    expectNoWrites();
  });
});

describe("listOpenReports (US-13 AC2)", () => {
  it("returns each open report with target, reason, details, reporter and an ISO date (US-13 AC2)", async () => {
    listOpenReportsStore.mockResolvedValue([reportRow()]);
    expect(await listOpenReports(ADMIN)).toEqual([
      {
        id: "rep1",
        targetType: "ACTIVITY",
        targetId: "act1",
        target: { label: "Pickup soccer", removed: false },
        reason: "SPAM",
        details: "Posts ads",
        reporter: { id: "u2", name: "Ada" },
        createdAt: "2026-11-30T12:00:00.000Z",
      },
    ]);
  });

  it("marks a deleted target as removed with a null label (US-13 AC2)", async () => {
    listOpenReportsStore.mockResolvedValue([reportRow({ targetType: "USER", targetId: "u9", targetLabel: null })]);
    const [report] = await listOpenReports(ADMIN);
    expect(report?.target).toEqual({ label: null, removed: true });
  });

  it("lists the newest report first even when the store does not sort (US-13 AC2)", async () => {
    listOpenReportsStore.mockResolvedValue([
      reportRow({ id: "old", createdAt: new Date("2026-11-28T12:00:00.000Z") }),
      reportRow({ id: "new", createdAt: new Date("2026-11-30T12:00:00.000Z") }),
      reportRow({ id: "mid", createdAt: new Date("2026-11-29T12:00:00.000Z") }),
    ]);
    expect((await listOpenReports(ADMIN)).map((r) => r.id)).toEqual(["new", "mid", "old"]);
  });

  it("returns an empty list when there are no open reports (US-13 AC2)", async () => {
    expect(await listOpenReports(ADMIN)).toEqual([]);
  });

  it("never passes through reporter email or other fields the store happens to include (security)", async () => {
    const leaky = {
      ...reportRow(),
      reporterId: "u2",
      status: "OPEN",
      reporter: { id: "u2", name: "Ada", email: "ada@northeastern.edu", passwordHash: "$2a$10$secret" },
    } as unknown as OpenReportRow;
    listOpenReportsStore.mockResolvedValue([leaky]);
    const text = JSON.stringify(await listOpenReports(ADMIN));
    expect(text).not.toContain("email");
    expect(text).not.toContain("ada@northeastern.edu");
    expect(text).not.toContain("passwordHash");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("reporterId");
  });
});

describe("getAdminStats (US-13 AC5)", () => {
  it("returns total users, activities this week, open reports and suspended users (US-13 AC5)", async () => {
    getStats.mockResolvedValue({ totalUsers: 1284, activitiesThisWeek: 37, openReports: 5, suspendedUsers: 2 });
    expect(await getAdminStats(ADMIN, new Date("2026-12-01T12:00:00.000Z"))).toEqual({
      totalUsers: 1284,
      activitiesThisWeek: 37,
      openReports: 5,
      suspendedUsers: 2,
    });
  });

  it("counts activities created in the last 7 days (US-13 AC5)", async () => {
    await getAdminStats(ADMIN, new Date("2026-12-08T12:00:00.000Z"));
    expect(getStats).toHaveBeenCalledWith(new Date("2026-12-01T12:00:00.000Z"));
  });

  it("uses the current time when no time is given (US-13 AC5)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-08T00:00:00.000Z"));
    await getAdminStats(ADMIN);
    expect(getStats).toHaveBeenCalledWith(new Date("2026-12-01T00:00:00.000Z"));
  });
});

describe("resolveReport: dismiss (US-13 AC3)", () => {
  it("dismisses an open report and records the admin as resolver (US-13 AC3)", async () => {
    expect(await resolveReport(ADMIN, "rep1", { action: "DISMISS" })).toEqual({
      id: "rep1",
      status: "DISMISSED",
      action: "DISMISS",
      resolvedById: "admin1",
    });
    expect(resolveReportTx).toHaveBeenCalledWith("rep1", "DISMISSED", "admin1");
  });

  it("runs in one ReadCommitted transaction (US-13 AC3)", async () => {
    await resolveReport(ADMIN, "rep1", { action: "DISMISS" });
    expect(transactionOptions).toEqual([{ isolation: "ReadCommitted" }]);
  });

  it("never reads or changes the target, so it works when the target was deleted (US-13 AC3)", async () => {
    findActivity.mockResolvedValue(null);
    findUser.mockResolvedValue(null);
    await resolveReport(ADMIN, "rep1", { action: "DISMISS" });
    expect(findActivity).not.toHaveBeenCalled();
    expect(findUser).not.toHaveBeenCalled();
    expect(cancelActivity).not.toHaveBeenCalled();
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });

  it("dismisses a USER report too (US-13 AC3)", async () => {
    findReport.mockResolvedValue({ id: "rep1", targetType: "USER", targetId: "u9", status: "OPEN" });
    expect(await resolveReport(ADMIN, "rep1", { action: "DISMISS" })).toMatchObject({ status: "DISMISSED" });
  });

  it("returns only id, status, action and resolvedById, never reporter data (security)", async () => {
    const result = await resolveReport(ADMIN, "rep1", { action: "DISMISS" });
    expect(Object.keys(result).sort()).toEqual(["action", "id", "resolvedById", "status"]);
  });
});

describe("resolveReport: report checks (US-13 AC3)", () => {
  it.each(["DISMISS", "REMOVE_ACTIVITY", "SUSPEND_USER"] as const)(
    "answers 404 NOT_FOUND for an unknown report with action %s (US-13 AC3)",
    async (action) => {
      findReport.mockResolvedValue(null);
      expectHttpError(await catchError(resolveReport(ADMIN, "nope", { action })), 404, "NOT_FOUND");
      expectNoWrites();
    },
  );

  it.each(["DISMISSED", "ACTIONED"] as const)(
    "answers 409 INVALID_STATE for a report that is already %s (US-13 AC3, duplicate resolution)",
    async (status) => {
      findReport.mockResolvedValue({ id: "rep1", targetType: "ACTIVITY", targetId: "act1", status });
      for (const action of ["DISMISS", "REMOVE_ACTIVITY"] as const) {
        expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action })), 409, "INVALID_STATE");
      }
      expectNoWrites();
    },
  );

  it("answers 400 VALIDATION_ERROR with an action field for REMOVE_ACTIVITY on a USER report (US-13 AC3)", async () => {
    findReport.mockResolvedValue({ id: "rep1", targetType: "USER", targetId: "u9", status: "OPEN" });
    const error = await catchError(resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" }));
    expectHttpError(error, 400, "VALIDATION_ERROR");
    expect(error).toHaveProperty(["fields", "action"]);
    expectNoWrites();
  });

  it("answers 400 VALIDATION_ERROR with an action field for SUSPEND_USER on an ACTIVITY report (US-13 AC3)", async () => {
    const error = await catchError(resolveReport(ADMIN, "rep1", { action: "SUSPEND_USER" }));
    expectHttpError(error, 400, "VALIDATION_ERROR");
    expect(error).toHaveProperty(["fields", "action"]);
    expectNoWrites();
  });

  it("answers 409 INVALID_STATE inside the transaction when the report compare-and-set matches nothing (US-13 AC3)", async () => {
    resolveReportTx.mockResolvedValue(false);
    const error = await catchError(resolveReport(ADMIN, "rep1", { action: "DISMISS" }));
    expectHttpError(error, 409, "INVALID_STATE");
    expect(rolledBack).toEqual([error]);
  });
});

describe("resolveReport: remove activity (US-13 AC3)", () => {
  it.each(["OPEN", "FULL"] as const)("cancels a %s activity and marks the report ACTIONED (US-13 AC3)", async (status) => {
    findActivity.mockResolvedValue({ id: "act1", status });
    expect(await resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" })).toEqual({
      id: "rep1",
      status: "ACTIONED",
      action: "REMOVE_ACTIVITY",
      resolvedById: "admin1",
    });
    expect(findActivity).toHaveBeenCalledWith("act1");
    expect(cancelActivity).toHaveBeenCalledWith("act1");
    expect(resolveReportTx).toHaveBeenCalledWith("rep1", "ACTIONED", "admin1");
  });

  it("does both writes in one Serializable transaction (US-13 AC3)", async () => {
    await resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" });
    expect(transactionOptions).toEqual([{ isolation: "Serializable" }]);
  });

  it("does not cancel an already CANCELLED activity but still resolves the report (US-13 AC3)", async () => {
    findActivity.mockResolvedValue({ id: "act1", status: "CANCELLED" });
    expect(await resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" })).toMatchObject({ status: "ACTIONED" });
    expect(cancelActivity).not.toHaveBeenCalled();
    expect(resolveReportTx).toHaveBeenCalledWith("rep1", "ACTIONED", "admin1");
  });

  it("answers 409 INVALID_STATE for a COMPLETED activity and writes nothing (US-13 AC3)", async () => {
    findActivity.mockResolvedValue({ id: "act1", status: "COMPLETED" });
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" })), 409, "INVALID_STATE");
    expectNoWrites();
  });

  it("answers 409 TARGET_REMOVED when the activity no longer exists (US-13 AC3)", async () => {
    findActivity.mockResolvedValue(null);
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" })), 409, "TARGET_REMOVED");
    expectNoWrites();
  });

  it("answers 409 CONCURRENT_UPDATE when the cancel compare-and-set matches nothing (US-13 AC3)", async () => {
    cancelActivity.mockResolvedValue(false);
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" })), 409, "CONCURRENT_UPDATE");
    expect(resolveReportTx).not.toHaveBeenCalled();
  });

  it("throws inside the transaction when the report was resolved after the cancel, so the cancel rolls back (US-13 AC3, rollback)", async () => {
    resolveReportTx.mockResolvedValue(false);
    const error = await catchError(resolveReport(ADMIN, "rep1", { action: "REMOVE_ACTIVITY" }));
    expectHttpError(error, 409, "INVALID_STATE");
    expect(cancelActivity).toHaveBeenCalledWith("act1");
    expect(rolledBack).toEqual([error]);
  });
});

describe("resolveReport: suspend user (US-13 AC3)", () => {
  beforeEach(() => {
    findReport.mockResolvedValue({ id: "rep1", targetType: "USER", targetId: "u9", status: "OPEN" });
  });

  it("suspends an ACTIVE user and marks the report ACTIONED (US-13 AC3)", async () => {
    expect(await resolveReport(ADMIN, "rep1", { action: "SUSPEND_USER" })).toEqual({
      id: "rep1",
      status: "ACTIONED",
      action: "SUSPEND_USER",
      resolvedById: "admin1",
    });
    expect(findUser).toHaveBeenCalledWith("u9");
    expect(setUserStatusTx).toHaveBeenCalledWith("u9", "ACTIVE", "SUSPENDED");
    expect(resolveReportTx).toHaveBeenCalledWith("rep1", "ACTIONED", "admin1");
  });

  it("does both writes in one ReadCommitted transaction (US-13 AC3)", async () => {
    await resolveReport(ADMIN, "rep1", { action: "SUSPEND_USER" });
    expect(transactionOptions).toEqual([{ isolation: "ReadCommitted" }]);
  });

  it("does not write the user again when already SUSPENDED but still resolves the report (US-13 AC3)", async () => {
    findUser.mockResolvedValue({ id: "u9", role: "USER", status: "SUSPENDED" });
    expect(await resolveReport(ADMIN, "rep1", { action: "SUSPEND_USER" })).toMatchObject({ status: "ACTIONED" });
    expect(setUserStatusTx).not.toHaveBeenCalled();
    expect(resolveReportTx).toHaveBeenCalledWith("rep1", "ACTIONED", "admin1");
  });

  it("answers 409 TARGET_REMOVED when the user no longer exists (US-13 AC3)", async () => {
    findUser.mockResolvedValue(null);
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "SUSPEND_USER" })), 409, "TARGET_REMOVED");
    expectNoWrites();
  });

  it("answers 403 FORBIDDEN when an admin tries to suspend themselves (security)", async () => {
    findReport.mockResolvedValue({ id: "rep1", targetType: "USER", targetId: "admin1", status: "OPEN" });
    findUser.mockResolvedValue({ id: "admin1", role: "ADMIN", status: "ACTIVE" });
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "SUSPEND_USER" })), 403, "FORBIDDEN");
    expectNoWrites();
  });

  it("answers 403 FORBIDDEN when the reported user is an admin (security)", async () => {
    findUser.mockResolvedValue({ id: "u9", role: "ADMIN", status: "ACTIVE" });
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "SUSPEND_USER" })), 403, "FORBIDDEN");
    expectNoWrites();
  });

  it("answers 409 CONCURRENT_UPDATE when the user compare-and-set matches nothing (US-13 AC3)", async () => {
    setUserStatusTx.mockResolvedValue(false);
    expectHttpError(await catchError(resolveReport(ADMIN, "rep1", { action: "SUSPEND_USER" })), 409, "CONCURRENT_UPDATE");
    expect(resolveReportTx).not.toHaveBeenCalled();
  });

  it("throws inside the transaction when the report was resolved after the suspension, so it rolls back (US-13 AC3, rollback)", async () => {
    resolveReportTx.mockResolvedValue(false);
    const error = await catchError(resolveReport(ADMIN, "rep1", { action: "SUSPEND_USER" }));
    expectHttpError(error, 409, "INVALID_STATE");
    expect(setUserStatusTx).toHaveBeenCalledWith("u9", "ACTIVE", "SUSPENDED");
    expect(rolledBack).toEqual([error]);
  });
});

describe("setUserStatus (US-13 AC3)", () => {
  it("suspends an ACTIVE user with a compare-and-set in a ReadCommitted transaction (US-13 AC3)", async () => {
    expect(await setUserStatus(ADMIN, "u9", { status: "SUSPENDED" })).toEqual({ id: "u9", status: "SUSPENDED" });
    expect(setUserStatusTx).toHaveBeenCalledWith("u9", "ACTIVE", "SUSPENDED");
    expect(transactionOptions).toEqual([{ isolation: "ReadCommitted" }]);
  });

  it("reactivates a SUSPENDED user (US-13 AC3)", async () => {
    findUser.mockResolvedValue({ id: "u9", role: "USER", status: "SUSPENDED" });
    expect(await setUserStatus(ADMIN, "u9", { status: "ACTIVE" })).toEqual({ id: "u9", status: "ACTIVE" });
    expect(setUserStatusTx).toHaveBeenCalledWith("u9", "SUSPENDED", "ACTIVE");
  });

  it.each(["ACTIVE", "SUSPENDED"] as const)("returns a user already %s unchanged without writing (US-13 AC3)", async (status) => {
    findUser.mockResolvedValue({ id: "u9", role: "USER", status });
    expect(await setUserStatus(ADMIN, "u9", { status })).toEqual({ id: "u9", status });
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });

  it("answers 403 FORBIDDEN when an admin changes their own status (security)", async () => {
    findUser.mockResolvedValue({ id: "admin1", role: "ADMIN", status: "ACTIVE" });
    expectHttpError(await catchError(setUserStatus(ADMIN, "admin1", { status: "SUSPENDED" })), 403, "FORBIDDEN");
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });

  it("answers 404 NOT_FOUND for an unknown user (US-13 AC3)", async () => {
    findUser.mockResolvedValue(null);
    expectHttpError(await catchError(setUserStatus(ADMIN, "nope", { status: "SUSPENDED" })), 404, "NOT_FOUND");
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });

  it("answers 403 FORBIDDEN for another admin and writes nothing (security)", async () => {
    findUser.mockResolvedValue({ id: "a2", role: "ADMIN", status: "ACTIVE" });
    expectHttpError(await catchError(setUserStatus(ADMIN, "a2", { status: "SUSPENDED" })), 403, "FORBIDDEN");
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });

  it("answers 409 CONCURRENT_UPDATE when the compare-and-set matches nothing (US-13 AC3)", async () => {
    setUserStatusTx.mockResolvedValue(false);
    expectHttpError(await catchError(setUserStatus(ADMIN, "u9", { status: "SUSPENDED" })), 409, "CONCURRENT_UPDATE");
  });
});
