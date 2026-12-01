// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { SessionUser } from "@/lib/auth/user-store";
import type * as AdminService from "@/lib/services/admin";
import type * as AdminStoreModule from "@/lib/services/admin-store";
import type { AdminStore, AdminTx } from "@/lib/services/admin-store";
import { ADMIN_RATE_LIMIT } from "@/lib/services/admin-policy";
import * as adminService from "@/lib/services/admin";
import * as routeModule from "@/app/api/v1/admin/reports/[id]/route";

const { PATCH } = routeModule;

// Real session code; only Auth.js and the user lookup are mocked, so 401/403 come from requireAdmin.
const auth = vi.hoisted(() => vi.fn());
const findById = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => ({ findById }) }));

// The real service, wrapped in a spy so a test can prove it was never reached.
vi.mock("@/lib/services/admin", async (importOriginal) => {
  const actual = await importOriginal<typeof AdminService>();
  return { ...actual, resolveReport: vi.fn(actual.resolveReport) };
});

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
const store: AdminStore = {
  transaction: (fn) => fn(tx),
  listOpenReports: async () => [],
  getStats: async () => ({ totalUsers: 0, activitiesThisWeek: 0, openReports: 0, suspendedUsers: 0 }),
};
let useRealStore = false;
vi.mock("@/lib/services/admin-store", async (importOriginal) => {
  const actual = await importOriginal<typeof AdminStoreModule>();
  return { ...actual, getAdminStore: () => (useRealStore ? actual.getAdminStore() : store) };
});

const resolveSpy = vi.mocked(adminService.resolveReport);
const STORE_MOCKS = [findReport, resolveReportTx, findActivity, cancelActivity, findUser, setUserStatusTx];

function account(role: "USER" | "ADMIN", id = role === "ADMIN" ? "admin1" : "u1"): SessionUser {
  return { id, name: "Avery", email: "avery@northeastern.edu", role, status: "ACTIVE" };
}

function signInAs(user: SessionUser) {
  auth.mockResolvedValue({ user: { id: user.id }, expires: "2099-01-01" });
  findById.mockResolvedValue(user);
}

function patch(
  payload: unknown,
  init: { id?: string; raw?: string; contentType?: string | null } = {},
) {
  const headers: Record<string, string> = {};
  if (init.contentType !== null) headers["content-type"] = init.contentType ?? "application/json";
  const id = init.id ?? "rep1";
  return PATCH(
    new Request(`http://localhost/api/v1/admin/reports/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers,
      body: init.raw ?? JSON.stringify(payload),
    }),
    { params: Promise.resolve({ id }) },
  );
}

function expectStoreUntouched() {
  for (const mock of STORE_MOCKS) expect(mock).not.toHaveBeenCalled();
}

beforeEach(() => {
  resetRateLimits();
  useRealStore = false;
  resolveSpy.mockClear();
  for (const mock of [auth, findById, ...STORE_MOCKS]) mock.mockReset();
  signInAs(account("ADMIN"));
  findReport.mockResolvedValue({ id: "rep1", targetType: "ACTIVITY", targetId: "act1", status: "OPEN" });
  resolveReportTx.mockResolvedValue(true);
  findActivity.mockResolvedValue({ id: "act1", status: "OPEN" });
  cancelActivity.mockResolvedValue(true);
  findUser.mockResolvedValue({ id: "u9", role: "USER", status: "ACTIVE" });
  setUserStatusTx.mockResolvedValue(true);
});

afterEach(() => vi.restoreAllMocks());

describe("PATCH /api/v1/admin/reports/[id]: access (US-13 AC1)", () => {
  it("returns 401 when not signed in", async () => {
    auth.mockResolvedValue(null);
    const response = await patch({ action: "DISMISS" });
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    expect(resolveSpy).not.toHaveBeenCalled();
    expectStoreUntouched();
  });

  it("checks auth before the content type, body and id: signed out with junk is still 401 (security)", async () => {
    auth.mockResolvedValue(null);
    const response = await patch(undefined, { raw: "{not json", contentType: "text/plain", id: "a b;" });
    expect(response.status).toBe(401);
    expect(resolveSpy).not.toHaveBeenCalled();
  });

  it("returns 403 FORBIDDEN for a USER and never calls the service (US-13 AC1)", async () => {
    signInAs(account("USER"));
    const response = await patch({ action: "DISMISS" });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
    expect(resolveSpy).not.toHaveBeenCalled();
    expectStoreUntouched();
  });

  it("returns 403 for a USER before reading a malformed body (security)", async () => {
    signInAs(account("USER"));
    expect((await patch(undefined, { raw: "{not json" })).status).toBe(403);
  });
});

describe("PATCH /api/v1/admin/reports/[id]: actions (US-13 AC3)", () => {
  it("dismisses a report and answers 200 with id, status, action and resolvedById (US-13 AC3)", async () => {
    const response = await patch({ action: "DISMISS" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { id: "rep1", status: "DISMISSED", action: "DISMISS", resolvedById: "admin1" },
    });
    expect(resolveReportTx).toHaveBeenCalledWith("rep1", "DISMISSED", "admin1");
  });

  it("removes the reported activity and answers 200 ACTIONED (US-13 AC3)", async () => {
    const response = await patch({ action: "REMOVE_ACTIVITY" });
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({
      id: "rep1",
      status: "ACTIONED",
      action: "REMOVE_ACTIVITY",
      resolvedById: "admin1",
    });
    expect(cancelActivity).toHaveBeenCalledWith("act1");
  });

  it("suspends the reported user and answers 200 ACTIONED (US-13 AC3)", async () => {
    findReport.mockResolvedValue({ id: "rep1", targetType: "USER", targetId: "u9", status: "OPEN" });
    const response = await patch({ action: "SUSPEND_USER" });
    expect(response.status).toBe(200);
    expect((await response.json()).data).toMatchObject({ status: "ACTIONED", action: "SUSPEND_USER" });
    expect(setUserStatusTx).toHaveBeenCalledWith("u9", "ACTIVE", "SUSPENDED");
  });

  it("passes the session admin, the route id and the parsed body to the service (US-13 AC3)", async () => {
    await patch({ action: "DISMISS" });
    expect(resolveSpy).toHaveBeenCalledWith(expect.objectContaining({ id: "admin1", role: "ADMIN" }), "rep1", {
      action: "DISMISS",
    });
  });

  it("never returns reporter data or emails in the answer (security)", async () => {
    const text = await (await patch({ action: "DISMISS" })).text();
    expect(text).not.toContain("reporter");
    expect(text).not.toContain("@northeastern.edu");
  });
});

describe("PATCH /api/v1/admin/reports/[id]: input (US-13 AC3)", () => {
  it.each([["text/plain"], ["application/x-www-form-urlencoded"], [null]])(
    "answers 400 VALIDATION_ERROR for content type %s",
    async (contentType) => {
      const response = await patch({ action: "DISMISS" }, { contentType });
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
      expect(resolveSpy).not.toHaveBeenCalled();
    },
  );

  it("answers 400 VALIDATION_ERROR for malformed JSON", async () => {
    const response = await patch(undefined, { raw: "{not json" });
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 400 with an action field error for an unknown action (US-13 AC3)", async () => {
    const response = await patch({ action: "DELETE_EVERYTHING" });
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(json.error.fields.action.length).toBeGreaterThan(0);
    expect(resolveSpy).not.toHaveBeenCalled();
  });

  it("answers 400 for extra keys such as resolvedById (security)", async () => {
    const response = await patch({ action: "DISMISS", resolvedById: "evil" });
    expect(response.status).toBe(400);
    expect(resolveReportTx).not.toHaveBeenCalled();
  });

  it("answers 400 with an action field error for REMOVE_ACTIVITY on a USER report (US-13 AC3)", async () => {
    findReport.mockResolvedValue({ id: "rep1", targetType: "USER", targetId: "u9", status: "OPEN" });
    const response = await patch({ action: "REMOVE_ACTIVITY" });
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(json.error.fields.action.length).toBeGreaterThan(0);
    expect(cancelActivity).not.toHaveBeenCalled();
  });

  it.each(["a b;", "x".repeat(65), "../x"])("answers 404 NOT_FOUND for malformed id %j without calling the service (security)", async (id) => {
    const response = await patch({ action: "DISMISS" }, { id });
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
    expect(resolveSpy).not.toHaveBeenCalled();
    expectStoreUntouched();
  });

  it("answers 404 NOT_FOUND for an unknown report (US-13 AC3)", async () => {
    findReport.mockResolvedValue(null);
    const response = await patch({ action: "DISMISS" });
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  });

  it("answers 409 INVALID_STATE for an already resolved report (US-13 AC3, duplicate resolution)", async () => {
    findReport.mockResolvedValue({ id: "rep1", targetType: "ACTIVITY", targetId: "act1", status: "DISMISSED" });
    const response = await patch({ action: "DISMISS" });
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("INVALID_STATE");
  });

  it("answers 409 TARGET_REMOVED when the activity is gone (US-13 AC3)", async () => {
    findActivity.mockResolvedValue(null);
    const response = await patch({ action: "REMOVE_ACTIVITY" });
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("TARGET_REMOVED");
  });
});

describe("PATCH /api/v1/admin/reports/[id]: hardening (security)", () => {
  it("rate limits per admin with 429 RATE_LIMITED and Retry-After", async () => {
    for (let i = 0; i < ADMIN_RATE_LIMIT.limit; i += 1) await patch({ action: "DISMISS" });
    const blocked = await patch({ action: "DISMISS" });
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
  });

  it("counts requests that fail validation too, before the body is read", async () => {
    for (let i = 0; i < ADMIN_RATE_LIMIT.limit; i += 1) await patch(undefined, { contentType: "text/plain" });
    expect((await patch({ action: "DISMISS" })).status).toBe(429);
  });

  it("limits each admin separately", async () => {
    for (let i = 0; i < ADMIN_RATE_LIMIT.limit + 1; i += 1) await patch(undefined, { raw: "{not json" });
    signInAs(account("ADMIN", "admin2"));
    expect((await patch({ action: "DISMISS" })).status).toBe(200);
  });

  it("answers 500 INTERNAL_ERROR without leaking the error text", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    resolveReportTx.mockRejectedValue(new Error("postgres://secret@host exploded"));
    const response = await patch({ action: "DISMISS" });
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("exploded");
  });

  it("fails closed with a generic 500 while the admin store is not configured", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    useRealStore = true;
    const response = await patch({ action: "DISMISS" });
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("not configured");
  });

  it.each(["GET", "POST", "PUT", "DELETE"])("does not export %s", (method) => {
    expect(routeModule).not.toHaveProperty(method);
  });
});
