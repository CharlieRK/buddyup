// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";

const cookieJar = new Map<string, string>();

// T5 contract change (#5): the stub read cookies itself and never trusted them. The real
// implementation delegates cookie/JWT verification to Auth.js `auth()`, which returns null for a
// missing, forged or otherwise unverifiable cookie. The mock models exactly that, so every
// assertion below (no cookie -> null, forged cookie -> null, 401/403 mapping) is unchanged.
vi.mock("@/auth", () => ({
  auth: async () => null,
}));

vi.mock("@/lib/auth/user-store", () => ({
  getUserStore: () => ({ findById: async () => null }),
}));

import {
  assertAdmin,
  getCurrentUser,
  requireAdmin,
  requireUser,
  type CurrentUser,
} from "@/lib/auth/session";

const admin: CurrentUser = { id: "a1", name: "Ada", email: "ada@northeastern.edu", role: "ADMIN" };
const student: CurrentUser = { id: "u1", name: "Sam", email: "sam@northeastern.edu", role: "USER" };

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("session stub (TODO #5 replaces it with Auth.js)", () => {
  beforeEach(() => cookieJar.clear());

  it("getCurrentUser returns null when there is no session cookie", async () => {
    expect(await getCurrentUser()).toBeNull();
  });

  it("getCurrentUser fails closed: an unverified session cookie is not trusted", async () => {
    cookieJar.set("session", JSON.stringify(admin));
    expect(await getCurrentUser()).toBeNull();
  });

  it("requireUser throws HttpError 401 UNAUTHENTICATED when signed out", async () => {
    const error = await catchError(requireUser());
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });

  it("requireUser still throws 401 with an unverified session cookie", async () => {
    cookieJar.set("session", "forged");
    expect(await catchError(requireUser())).toMatchObject({ status: 401 });
  });

  it("requireAdmin throws 401 when signed out", async () => {
    expect(await catchError(requireAdmin())).toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });
});

describe("assertAdmin", () => {
  it("throws 401 UNAUTHENTICATED for no user", () => {
    expect(() => assertAdmin(null)).toThrowError(HttpError);
    try {
      assertAdmin(null);
    } catch (error) {
      expect(error).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    }
  });

  it("throws 403 FORBIDDEN for a non-admin", () => {
    try {
      assertAdmin(student);
      throw new Error("expected assertAdmin to throw");
    } catch (error) {
      expect(error).toMatchObject({ status: 403, code: "FORBIDDEN" });
    }
  });

  it("returns the user for an admin", () => {
    expect(assertAdmin(admin)).toEqual(admin);
  });
});
