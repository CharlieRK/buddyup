// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byteLength, escapeAll, padToBytes, spyOnBody } from "@/lib/api/body-spy.testing";
import { HttpError } from "@/lib/api/http-error";
import { checkRateLimit, resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import { PROFILE_READ_RATE_LIMIT, PROFILE_UPDATE_RATE_LIMIT } from "@/lib/services/profile-policy";
import type { ProfileRecord, ProfileStore } from "@/lib/services/profile-store";
import * as routeModule from "@/app/api/v1/users/me/route";

const { GET, PATCH } = routeModule;

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const findProfile = vi.fn<ProfileStore["findProfile"]>();
const updateProfile = vi.fn<ProfileStore["updateProfile"]>();
const store: ProfileStore = { findProfile, updateProfile };
vi.mock("@/lib/services/profile-store", () => ({ getProfileStore: () => store }));

const USER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };
const RECORD: ProfileRecord = {
  id: "u1",
  name: "Ada Lovelace",
  email: "ada@northeastern.edu",
  major: "Mathematics",
  gradYear: 2027,
  interests: ["Chess"],
  status: "ACTIVE",
};
const MY_PROFILE = {
  id: "u1",
  name: "Ada Lovelace",
  email: "ada@northeastern.edu",
  major: "Mathematics",
  gradYear: 2027,
  interests: ["Chess"],
};
const VALID = '{"name":"Ada Lovelace"}';
const UNAUTHENTICATED = () => new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");

function patchRequest(body: string, contentType: string | null = "application/json") {
  const headers: Record<string, string> = {};
  if (contentType !== null) headers["content-type"] = contentType;
  return new Request("http://localhost/api/v1/users/me", { method: "PATCH", headers, body });
}

const patch = (body: unknown) => PATCH(patchRequest(JSON.stringify(body)));

beforeEach(() => {
  resetRateLimits();
  for (const mock of [requireUser, findProfile, updateProfile]) mock.mockReset();
  requireUser.mockResolvedValue(USER);
  findProfile.mockResolvedValue({ ...RECORD, passwordHash: "$2a$10$leak", role: "USER" } as ProfileRecord);
  updateProfile.mockImplementation(async (id, data) => ({ ...RECORD, id, ...data }));
});

afterEach(() => vi.restoreAllMocks());

describe("GET /api/v1/users/me", () => {
  it("returns 401 when not signed in", async () => {
    requireUser.mockRejectedValue(UNAUTHENTICATED());
    const response = await GET();
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(findProfile).not.toHaveBeenCalled();
  });

  it("answers 200 with the signed-in user's profile and no-store (US-03 AC1)", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ data: MY_PROFILE });
    expect(text).not.toContain("passwordHash");
    expect(text).not.toContain("role");
    expect(findProfile).toHaveBeenCalledWith("u1");
  });

  it("answers 429 RATE_LIMITED with Retry-After once profile-read:<userId> is used up (security)", async () => {
    for (let i = 0; i < PROFILE_READ_RATE_LIMIT.limit; i += 1) checkRateLimit("profile-read:u1", PROFILE_READ_RATE_LIMIT);
    const response = await GET();
    expect(response.status).toBe(429);
    expect((await response.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(findProfile).not.toHaveBeenCalled();
  });

  it("answers 500 INTERNAL_ERROR without leaking the error text (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    findProfile.mockRejectedValue(new Error("postgres://secret@host exploded"));
    const response = await GET();
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(text).not.toContain("secret");
  });
});

describe("PATCH /api/v1/users/me: access", () => {
  it("returns 401 when not signed in", async () => {
    requireUser.mockRejectedValue(UNAUTHENTICATED());
    const response = await patch({ name: "Ada" });
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("checks auth before reading a malformed body: still 401 and the body is never touched (security)", async () => {
    requireUser.mockRejectedValue(UNAUTHENTICATED());
    const spy = spyOnBody(patchRequest("{not json", "text/plain"));
    expect((await PATCH(spy.request)).status).toBe(401);
    expect(spy.reads).toEqual([]);
  });
});

describe("PATCH /api/v1/users/me: editing (US-03 AC2)", () => {
  it("saves the parsed profile for the session user and answers 200 with it (US-03 AC2)", async () => {
    const response = await patch({
      name: "  Ada L ",
      major: "",
      gradYear: 2030,
      interests: ["Chess", "chess", "Go"],
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(updateProfile).toHaveBeenCalledWith("u1", {
      name: "Ada L",
      major: null,
      gradYear: 2030,
      interests: ["Chess", "Go"],
    });
    expect(await response.json()).toEqual({
      data: { ...MY_PROFILE, name: "Ada L", major: null, gradYear: 2030, interests: ["Chess", "Go"] },
    });
  });

  it("answers 400 with a name field error for a blank name and saves nothing (US-03 AC1)", async () => {
    const response = await patch({ name: "   " });
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(json.error.fields.name).toEqual(["Add your name."]);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("answers 400 for an empty object (US-03 AC2)", async () => {
    expect((await patch({})).status).toBe(400);
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("answers 400 and saves nothing for a body with role, email or status (security)", async () => {
    for (const extra of [{ role: "ADMIN" }, { email: "evil@northeastern.edu" }, { status: "ACTIVE" }]) {
      expect((await patch({ name: "Ada", ...extra })).status).toBe(400);
    }
    expect(updateProfile).not.toHaveBeenCalled();
  });
});

// #41 review item 2: the window is [current UTC year, +6], computed per request.
describe("PATCH /api/v1/users/me: graduation year window after New Year (US-03 AC1, #41 review)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-01T00:00:00.000Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("saves a major-only update for a user whose saved year (2026) has left the window", async () => {
    findProfile.mockResolvedValue({ ...RECORD, gradYear: 2026 });
    const response = await patch({ major: "Physics" });
    expect(response.status).toBe(200);
    expect(updateProfile).toHaveBeenCalledWith("u1", { major: "Physics" });
  });

  it("still rejects a newly submitted year outside the window with 400 and saves nothing", async () => {
    const response = await patch({ gradYear: 2026 });
    const json = await response.json();
    expect(response.status).toBe(400);
    expect(json.error.fields.gradYear).toEqual(["Pick a year between 2027 and 2033."]);
    expect(updateProfile).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/v1/users/me: body hardening (security)", () => {
  it("answers 400 Send your profile as JSON. for a non-JSON or missing content type", async () => {
    for (const contentType of ["text/plain", "application/json-evil", null]) {
      const response = await PATCH(patchRequest(VALID, contentType));
      expect(response.status).toBe(400);
      expect((await response.json()).error).toMatchObject({
        code: "VALIDATION_ERROR",
        message: "Send your profile as JSON.",
      });
    }
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("answers 400 VALIDATION_ERROR for malformed JSON", async () => {
    const response = await PATCH(patchRequest("{not json"));
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  it("accepts a 4096-byte body and rejects 4097 bytes with 400 without saving", async () => {
    expect((await PATCH(patchRequest(padToBytes(VALID, 4096)))).status).toBe(200);
    updateProfile.mockClear();
    const response = await PATCH(patchRequest(padToBytes(VALID, 4097)));
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("accepts the worst-case valid body with every character \\u-escaped", async () => {
    const name = "n".repeat(60);
    const major = "m".repeat(60);
    const interests = ["a", "b", "c", "d", "e"].map((letter) => letter.repeat(24));
    const body = `{"name":"${escapeAll(name)}","major":"${escapeAll(major)}","gradYear":null,"interests":[${interests
      .map((tag) => `"${escapeAll(tag)}"`)
      .join(",")}]}`;
    expect(byteLength(body)).toBeLessThanOrEqual(4096);
    expect((await PATCH(patchRequest(body))).status).toBe(200);
    expect(updateProfile).toHaveBeenCalledWith("u1", { name, major, gradYear: null, interests });
  });

  it("allows 30 updates, then answers 429 RATE_LIMITED with Retry-After before reading the body", async () => {
    for (let i = 0; i < PROFILE_UPDATE_RATE_LIMIT.limit; i += 1) expect((await PATCH(patchRequest(VALID))).status).toBe(200);
    const spy = spyOnBody(patchRequest(VALID));
    const blocked = await PATCH(spy.request);
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(blocked.headers.get("Cache-Control")).toBe("no-store");
    expect(spy.reads).toEqual([]);
  });

  it("uses the profile-update:<userId> bucket, counting failed validations too", async () => {
    for (let i = 0; i < PROFILE_UPDATE_RATE_LIMIT.limit - 1; i += 1) await PATCH(patchRequest(VALID, "text/plain"));
    checkRateLimit("profile-update:u1", PROFILE_UPDATE_RATE_LIMIT);
    expect((await PATCH(patchRequest(VALID))).status).toBe(429);
    requireUser.mockResolvedValue({ ...USER, id: "u2" });
    expect((await PATCH(patchRequest(VALID))).status).toBe(200);
  });

  it("exports only GET and PATCH", () => {
    for (const method of ["POST", "PUT", "DELETE"]) expect(routeModule).not.toHaveProperty(method);
  });
});
