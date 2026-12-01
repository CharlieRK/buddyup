// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { SessionUser } from "@/lib/auth/user-store";
import type * as AdminService from "@/lib/services/admin";
import type * as AdminStoreModule from "@/lib/services/admin-store";
import type { AdminStore, AdminTx } from "@/lib/services/admin-store";
import { ADMIN_RATE_LIMIT } from "@/lib/services/admin-policy";
import * as adminService from "@/lib/services/admin";
import * as routeModule from "@/app/api/v1/admin/users/[id]/route";

const { PATCH } = routeModule;

// Real session code; only Auth.js and the user lookup are mocked, so 401/403 come from requireAdmin.
const auth = vi.hoisted(() => vi.fn());
const findById = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => ({ findById }) }));

// The real service, wrapped in a spy so a test can prove it was never reached.
vi.mock("@/lib/services/admin", async (importOriginal) => {
  const actual = await importOriginal<typeof AdminService>();
  return { ...actual, setUserStatus: vi.fn(actual.setUserStatus) };
});

const findUser = vi.fn<AdminTx["findUser"]>();
const setUserStatusTx = vi.fn<AdminTx["setUserStatus"]>();
const unused = async (): Promise<never> => {
  throw new Error("not used by PATCH /admin/users/:id");
};
const tx: AdminTx = {
  findReport: unused,
  resolveReport: unused,
  findActivity: unused,
  cancelActivity: unused,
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

const setStatusSpy = vi.mocked(adminService.setUserStatus);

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
  const id = init.id ?? "u9";
  return PATCH(
    new Request(`http://localhost/api/v1/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers,
      body: init.raw ?? JSON.stringify(payload),
    }),
    { params: Promise.resolve({ id }) },
  );
}

beforeEach(() => {
  resetRateLimits();
  useRealStore = false;
  setStatusSpy.mockClear();
  for (const mock of [auth, findById, findUser, setUserStatusTx]) mock.mockReset();
  signInAs(account("ADMIN"));
  findUser.mockResolvedValue({ id: "u9", role: "USER", status: "ACTIVE" });
  setUserStatusTx.mockResolvedValue(true);
});

afterEach(() => vi.restoreAllMocks());

describe("PATCH /api/v1/admin/users/[id]: access (US-13 AC1)", () => {
  it("returns 401 when not signed in", async () => {
    auth.mockResolvedValue(null);
    const response = await patch({ status: "SUSPENDED" });
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    expect(setStatusSpy).not.toHaveBeenCalled();
    expect(findUser).not.toHaveBeenCalled();
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });

  it("checks auth before the content type, body and id: signed out with junk is still 401 (security)", async () => {
    auth.mockResolvedValue(null);
    const response = await patch(undefined, { raw: "{not json", contentType: "text/plain", id: "a b;" });
    expect(response.status).toBe(401);
    expect(setStatusSpy).not.toHaveBeenCalled();
  });

  it("returns 403 FORBIDDEN for a USER and never calls the service (US-13 AC1)", async () => {
    signInAs(account("USER"));
    const response = await patch({ status: "SUSPENDED" });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
    expect(setStatusSpy).not.toHaveBeenCalled();
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/v1/admin/users/[id]: status changes (US-13 AC3)", () => {
  it("suspends a user and answers 200 with id and status (US-13 AC3)", async () => {
    const response = await patch({ status: "SUSPENDED" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: "u9", status: "SUSPENDED" } });
    expect(setUserStatusTx).toHaveBeenCalledWith("u9", "ACTIVE", "SUSPENDED");
  });

  it("reactivates a suspended user (US-13 AC3)", async () => {
    findUser.mockResolvedValue({ id: "u9", role: "USER", status: "SUSPENDED" });
    const response = await patch({ status: "ACTIVE" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: "u9", status: "ACTIVE" } });
    expect(setUserStatusTx).toHaveBeenCalledWith("u9", "SUSPENDED", "ACTIVE");
  });

  it("answers 200 without writing when the user already has that status (US-13 AC3)", async () => {
    const response = await patch({ status: "ACTIVE" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: "u9", status: "ACTIVE" } });
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });

  it("passes the session admin, the route id and the parsed body to the service (US-13 AC3)", async () => {
    await patch({ status: "SUSPENDED" });
    expect(setStatusSpy).toHaveBeenCalledWith(expect.objectContaining({ id: "admin1", role: "ADMIN" }), "u9", {
      status: "SUSPENDED",
    });
  });

  it("never returns email, role or password data (security)", async () => {
    const text = await (await patch({ status: "SUSPENDED" })).text();
    expect(text).not.toContain("email");
    expect(text).not.toContain("role");
    expect(text).not.toContain("password");
  });

  it("answers 403 FORBIDDEN when an admin changes their own status (security)", async () => {
    findUser.mockResolvedValue({ id: "admin1", role: "ADMIN", status: "ACTIVE" });
    const response = await patch({ status: "SUSPENDED" }, { id: "admin1" });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });

  it("answers 403 FORBIDDEN for another admin (security)", async () => {
    findUser.mockResolvedValue({ id: "a2", role: "ADMIN", status: "ACTIVE" });
    const response = await patch({ status: "SUSPENDED" }, { id: "a2" });
    expect(response.status).toBe(403);
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });

  it("answers 404 NOT_FOUND for an unknown user (US-13 AC3)", async () => {
    findUser.mockResolvedValue(null);
    const response = await patch({ status: "SUSPENDED" });
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  });

  it("answers 409 CONCURRENT_UPDATE when the status changed meanwhile (US-13 AC3, concurrency)", async () => {
    setUserStatusTx.mockResolvedValue(false);
    const response = await patch({ status: "SUSPENDED" });
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("CONCURRENT_UPDATE");
  });
});

describe("PATCH /api/v1/admin/users/[id]: input (US-13 AC3)", () => {
  it.each([["text/plain"], ["application/x-www-form-urlencoded"], [null]])(
    "answers 400 VALIDATION_ERROR for content type %s",
    async (contentType) => {
      const response = await patch({ status: "SUSPENDED" }, { contentType });
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
      expect(setStatusSpy).not.toHaveBeenCalled();
    },
  );

  it("answers 400 VALIDATION_ERROR for malformed JSON", async () => {
    const response = await patch(undefined, { raw: "{not json" });
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 400 with a status field error for an unknown status (US-13 AC3)", async () => {
    const response = await patch({ status: "BANNED" });
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error.fields.status.length).toBeGreaterThan(0);
    expect(setStatusSpy).not.toHaveBeenCalled();
  });

  it("answers 400 for extra keys such as role (security)", async () => {
    const response = await patch({ status: "ACTIVE", role: "ADMIN" });
    expect(response.status).toBe(400);
    expect(setUserStatusTx).not.toHaveBeenCalled();
  });

  it.each(["a b;", "x".repeat(65), "../x"])("answers 404 NOT_FOUND for malformed id %j without calling the service (security)", async (id) => {
    const response = await patch({ status: "SUSPENDED" }, { id });
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
    expect(setStatusSpy).not.toHaveBeenCalled();
    expect(findUser).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/v1/admin/users/[id]: hardening (security)", () => {
  it("rate limits per admin with 429 RATE_LIMITED and Retry-After", async () => {
    for (let i = 0; i < ADMIN_RATE_LIMIT.limit; i += 1) await patch({ status: "SUSPENDED" });
    const blocked = await patch({ status: "SUSPENDED" });
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
  });

  it("counts requests that fail validation too, before the body is read", async () => {
    for (let i = 0; i < ADMIN_RATE_LIMIT.limit; i += 1) await patch(undefined, { contentType: "text/plain" });
    expect((await patch({ status: "SUSPENDED" })).status).toBe(429);
  });

  it("answers 500 INTERNAL_ERROR without leaking the error text", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    setUserStatusTx.mockRejectedValue(new Error("postgres://secret@host exploded"));
    const response = await patch({ status: "SUSPENDED" });
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("exploded");
  });

  it("fails closed with a generic 500 while the admin store is not configured", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    useRealStore = true;
    const response = await patch({ status: "SUSPENDED" });
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("not configured");
  });

  it.each(["GET", "POST", "PUT", "DELETE"])("does not export %s", (method) => {
    expect(routeModule).not.toHaveProperty(method);
  });
});
