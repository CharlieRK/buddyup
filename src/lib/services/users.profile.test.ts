// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import type { CurrentUser } from "@/lib/auth/session";
import type { ProfileRecord, ProfileStore } from "@/lib/services/profile-store";
import { getMyProfile, getPublicProfile, updateMyProfile } from "@/lib/services/users";
import type { UpdateProfileInput } from "@/lib/validation/users";

const USER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };

const findProfile = vi.fn<ProfileStore["findProfile"]>();
const updateProfile = vi.fn<ProfileStore["updateProfile"]>();
const store: ProfileStore = { findProfile, updateProfile };

function record(overrides: Partial<ProfileRecord> = {}): ProfileRecord {
  return {
    id: "u1",
    name: "Ada Lovelace",
    email: "ada@northeastern.edu",
    major: "Mathematics",
    gradYear: 2027,
    interests: ["Chess"],
    status: "ACTIVE",
    ...overrides,
  };
}

// A store row with columns the services must never pass through.
function leakyRecord(overrides: Partial<ProfileRecord> = {}): ProfileRecord {
  return { ...record(overrides), passwordHash: "$2a$10$leak", role: "ADMIN" } as ProfileRecord;
}

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected a rejection");
}

beforeEach(() => {
  findProfile.mockReset();
  updateProfile.mockReset();
  findProfile.mockResolvedValue(record());
  updateProfile.mockImplementation(async (id, data) => record({ id, ...data }));
});

describe("getMyProfile", () => {
  it("returns the signed-in user's id, name, email, major, graduation year and interests (US-03 AC1)", async () => {
    findProfile.mockResolvedValue(leakyRecord());
    const profile = await getMyProfile(USER, store);
    expect(findProfile).toHaveBeenCalledWith("u1");
    expect(profile).toEqual({
      id: "u1",
      name: "Ada Lovelace",
      email: "ada@northeastern.edu",
      major: "Mathematics",
      gradYear: 2027,
      interests: ["Chess"],
    });
  });

  it("answers 404 NOT_FOUND when the store has no profile (US-03 AC2)", async () => {
    findProfile.mockResolvedValue(null);
    const error = await failure(getMyProfile(USER, store));
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });
});

describe("updateMyProfile", () => {
  it("writes only the keys present in the input, for the session user (US-03 AC2)", async () => {
    await updateMyProfile(USER, { name: "Ada L" }, store);
    expect(updateProfile).toHaveBeenCalledWith("u1", { name: "Ada L" });
  });

  it("writes all four fields, including null major and graduation year (US-03 AC2)", async () => {
    const input: UpdateProfileInput = { name: "Ada", major: null, gradYear: null, interests: ["Chess", "Go"] };
    const profile = await updateMyProfile(USER, input, store);
    expect(updateProfile).toHaveBeenCalledWith("u1", input);
    expect(profile).toMatchObject({ major: null, gradYear: null, interests: ["Chess", "Go"] });
  });

  it("never forwards id, email, role or status even if the input carries them (security)", async () => {
    const input = { name: "Ada", id: "u2", email: "evil@x.com", role: "ADMIN", status: "ACTIVE" } as UpdateProfileInput;
    await updateMyProfile(USER, input, store);
    expect(updateProfile).toHaveBeenCalledWith("u1", { name: "Ada" });
  });

  it("returns only MyProfile keys even if the store returns more (security)", async () => {
    updateProfile.mockResolvedValue(leakyRecord({ name: "Ada L" }));
    const profile = await updateMyProfile(USER, { name: "Ada L" }, store);
    expect(Object.keys(profile).sort()).toEqual(["email", "gradYear", "id", "interests", "major", "name"]);
  });

  it("answers 404 NOT_FOUND when the store finds no user to update (US-03 AC2)", async () => {
    updateProfile.mockResolvedValue(null);
    expect(await failure(updateMyProfile(USER, { name: "Ada" }, store))).toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
  });
});

describe("getPublicProfile", () => {
  it("returns id, name, major, graduation year and interests, never email, role or status (US-03 AC3)", async () => {
    findProfile.mockResolvedValue(leakyRecord({ id: "u9", email: "grace@northeastern.edu" }));
    const profile = await getPublicProfile(USER, "u9", store);
    expect(findProfile).toHaveBeenCalledWith("u9");
    expect(profile).toEqual({ id: "u9", name: "Ada Lovelace", major: "Mathematics", gradYear: 2027, interests: ["Chess"] });
    expect(JSON.stringify(profile)).not.toContain("northeastern.edu");
  });

  it.each([
    ["missing", null],
    ["suspended", record({ id: "u9", status: "SUSPENDED" })],
  ])("answers 404 NOT_FOUND for a %s user (US-03 AC3)", async (_label, found) => {
    findProfile.mockResolvedValue(found);
    expect(await failure(getPublicProfile(USER, "u9", store))).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("answers 404 NOT_FOUND for malformed ids without touching the store (security)", async () => {
    for (const id of ["", "a b;", "../x", "x".repeat(65)]) {
      expect(await failure(getPublicProfile(USER, id, store))).toMatchObject({ status: 404, code: "NOT_FOUND" });
    }
    expect(findProfile).not.toHaveBeenCalled();
  });

  it("lets store errors propagate unchanged (security)", async () => {
    const boom = new Error("db down");
    findProfile.mockRejectedValue(boom);
    await expect(getPublicProfile(USER, "u9", store)).rejects.toBe(boom);
  });
});
