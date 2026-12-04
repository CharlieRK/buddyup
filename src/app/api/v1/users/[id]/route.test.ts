// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { checkRateLimit, resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import { PROFILE_VIEW_RATE_LIMIT } from "@/lib/services/profile-policy";
import type { ProfileRecord, ProfileStore } from "@/lib/services/profile-store";
import * as routeModule from "@/app/api/v1/users/[id]/route";

const { GET } = routeModule;

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const findProfile = vi.fn<ProfileStore["findProfile"]>();
const store: ProfileStore = {
  findProfile,
  updateProfile: async () => {
    throw new Error("not used by GET /users/:id");
  },
};
vi.mock("@/lib/services/profile-store", () => ({ getProfileStore: () => store }));

const VIEWER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };
const HOST_EMAIL = "grace.hopper@northeastern.edu";
const HOST: ProfileRecord = {
  id: "host1",
  name: "Grace Hopper",
  email: HOST_EMAIL,
  major: "Computer Science",
  gradYear: 2028,
  interests: ["Sailing", "Compilers"],
  status: "ACTIVE",
};

function get(id = "host1", params: Promise<{ id: string }> = Promise.resolve({ id })) {
  return GET(new Request(`http://localhost/api/v1/users/${encodeURIComponent(id)}`), { params });
}

beforeEach(() => {
  resetRateLimits();
  requireUser.mockReset();
  findProfile.mockReset();
  requireUser.mockResolvedValue(VIEWER);
  findProfile.mockResolvedValue({ ...HOST, passwordHash: "$2a$10$leak", role: "ADMIN" } as ProfileRecord);
});

afterEach(() => vi.restoreAllMocks());

describe("GET /api/v1/users/[id]", () => {
  it("returns 401 when not signed in, without reading params or the store", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const params = Promise.resolve({ id: "host1" });
    const then = vi.spyOn(params, "then");
    const response = await get("host1", params);
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(then).not.toHaveBeenCalled();
    expect(findProfile).not.toHaveBeenCalled();
  });

  it("answers 200 with the public profile summary and no-store (US-03 AC3)", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      data: {
        id: "host1",
        name: "Grace Hopper",
        major: "Computer Science",
        gradYear: 2028,
        interests: ["Sailing", "Compilers"],
      },
    });
    expect(findProfile).toHaveBeenCalledWith("host1");
  });

  it("never returns the email, role, status or password data (US-03 AC3 privacy)", async () => {
    const text = await (await get()).text();
    expect(text).not.toContain(HOST_EMAIL);
    expect(text).not.toContain("email");
    expect(text).not.toContain("role");
    expect(text).not.toContain("status");
    expect(text).not.toContain("password");
  });

  it.each([
    ["a missing user", null],
    ["a suspended user", { ...HOST, status: "SUSPENDED" as const }],
  ])("answers 404 NOT_FOUND with no-store for %s (US-03 AC3)", async (_label, found) => {
    findProfile.mockResolvedValue(found);
    const response = await get();
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers the same 404 for malformed ids as for a missing user, without touching the store (security)", async () => {
    findProfile.mockResolvedValue(null);
    const missing = await (await get("nobody")).json();
    findProfile.mockClear();
    for (const id of ["a b;", "../x", "x".repeat(65)]) {
      const response = await get(id);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual(missing);
    }
    expect(findProfile).not.toHaveBeenCalled();
  });

  it("answers 429 RATE_LIMITED with Retry-After once profile-view:<userId> is used up (security)", async () => {
    for (let i = 0; i < PROFILE_VIEW_RATE_LIMIT.limit; i += 1) checkRateLimit("profile-view:u1", PROFILE_VIEW_RATE_LIMIT);
    const response = await get();
    expect(response.status).toBe(429);
    expect((await response.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(findProfile).not.toHaveBeenCalled();
  });

  it("exports only GET (security)", () => {
    for (const method of ["PATCH", "POST", "PUT", "DELETE"]) expect(routeModule).not.toHaveProperty(method);
  });
});
