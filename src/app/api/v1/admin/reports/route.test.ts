// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { SessionUser } from "@/lib/auth/user-store";
import type * as AdminService from "@/lib/services/admin";
import type * as AdminStoreModule from "@/lib/services/admin-store";
import type { AdminStore, OpenReportRow } from "@/lib/services/admin-store";
import { ADMIN_RATE_LIMIT } from "@/lib/services/admin-policy";
import * as adminService from "@/lib/services/admin";
import * as routeModule from "@/app/api/v1/admin/reports/route";

// Real session code; only Auth.js and the user lookup are mocked, so 401/403 come from requireAdmin.
const auth = vi.hoisted(() => vi.fn());
const findById = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => ({ findById }) }));

// The real service, wrapped in spies so a test can prove it was never reached.
vi.mock("@/lib/services/admin", async (importOriginal) => {
  const actual = await importOriginal<typeof AdminService>();
  return { ...actual, listOpenReports: vi.fn(actual.listOpenReports) };
});

const listOpenReportsStore = vi.fn<AdminStore["listOpenReports"]>();
const transaction = vi.fn();
const store: AdminStore = {
  transaction: (fn, options) => {
    transaction(options);
    throw new Error("transactions are not used by GET");
  },
  listOpenReports: listOpenReportsStore,
  getStats: async () => ({ totalUsers: 0, activitiesThisWeek: 0, openReports: 0, suspendedUsers: 0 }),
};
let useRealStore = false;
vi.mock("@/lib/services/admin-store", async (importOriginal) => {
  const actual = await importOriginal<typeof AdminStoreModule>();
  return { ...actual, getAdminStore: () => (useRealStore ? actual.getAdminStore() : store) };
});

// Whether GET is declared with or without a request parameter, it can be called with one.
const GET: (request: Request) => Promise<Response> = routeModule.GET;
const listSpy = vi.mocked(adminService.listOpenReports);

function account(role: "USER" | "ADMIN", id = role === "ADMIN" ? "admin1" : "u1"): SessionUser {
  return { id, name: "Avery", email: "avery@northeastern.edu", role, status: "ACTIVE" };
}

function signInAs(user: SessionUser) {
  auth.mockResolvedValue({ user: { id: user.id }, expires: "2099-01-01" });
  findById.mockResolvedValue(user);
}

function get() {
  return GET(new Request("http://localhost/api/v1/admin/reports", { method: "GET" }));
}

const ROW: OpenReportRow = {
  id: "rep1",
  targetType: "ACTIVITY",
  targetId: "act1",
  reason: "SPAM",
  details: "Posts ads",
  createdAt: new Date("2026-11-30T12:00:00.000Z"),
  reporter: { id: "u2", name: "Ada" },
  targetLabel: "Pickup soccer",
};

beforeEach(() => {
  resetRateLimits();
  useRealStore = false;
  listSpy.mockClear();
  for (const mock of [auth, findById, listOpenReportsStore, transaction]) mock.mockReset();
  listOpenReportsStore.mockResolvedValue([ROW]);
  signInAs(account("ADMIN"));
});

afterEach(() => vi.restoreAllMocks());

describe("GET /api/v1/admin/reports", () => {
  it("returns 401 when not signed in", async () => {
    auth.mockResolvedValue(null);
    const response = await get();
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    expect(listSpy).not.toHaveBeenCalled();
    expect(listOpenReportsStore).not.toHaveBeenCalled();
  });

  it("returns 401 for a suspended account with a still-valid session (US-13 AC4)", async () => {
    signInAs({ ...account("ADMIN"), status: "SUSPENDED" });
    expect((await get()).status).toBe(401);
    expect(listSpy).not.toHaveBeenCalled();
  });

  it("returns 403 FORBIDDEN for a USER and never calls the service (US-13 AC1)", async () => {
    signInAs(account("USER"));
    const response = await get();
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
    expect(listSpy).not.toHaveBeenCalled();
    expect(listOpenReportsStore).not.toHaveBeenCalled();
  });

  it("lists open reports with target, reason, reporter and date for an admin (US-13 AC2)", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [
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
      ],
    });
  });

  it("answers with Cache-Control: no-store (security)", async () => {
    const response = await get();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers 200 with an empty list when there are no open reports (US-13 AC2)", async () => {
    listOpenReportsStore.mockResolvedValue([]);
    const response = await get();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [] });
  });

  it("rate limits per admin with 429 RATE_LIMITED and Retry-After (security)", async () => {
    for (let i = 0; i < ADMIN_RATE_LIMIT.limit; i += 1) expect((await get()).status).toBe(200);
    const blocked = await get();
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
  });

  it("limits each admin separately (security)", async () => {
    for (let i = 0; i < ADMIN_RATE_LIMIT.limit + 1; i += 1) await get();
    signInAs(account("ADMIN", "admin2"));
    expect((await get()).status).toBe(200);
  });

  it("answers 500 INTERNAL_ERROR without leaking the error text (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    listOpenReportsStore.mockRejectedValue(new Error("postgres://secret@host exploded"));
    const response = await get();
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("exploded");
  });

  it("fails closed with a generic 500 while the admin store is not configured (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    useRealStore = true;
    const response = await get();
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("not configured");
  });

  it.each(["POST", "PUT", "DELETE"])("does not export %s (security)", (method) => {
    expect(routeModule).not.toHaveProperty(method);
  });
});
