// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import type { StoredUser } from "@/lib/auth/user-store";

const auth = vi.hoisted(() => vi.fn());
const findById = vi.hoisted(() => vi.fn());

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => ({ findById }) }));
// Keeps the old cookie-reading stub from failing for an unrelated reason (no request scope).
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { getCurrentUser, requireAdmin, requireUser } from "@/lib/auth/session";

const row: StoredUser = {
  id: "u1",
  name: "Sam",
  email: "sam@northeastern.edu",
  role: "USER",
  status: "ACTIVE",
  passwordHash: "$2b$10$hash",
};

function sessionFor(role: "USER" | "ADMIN", id: string | undefined = "u1") {
  return { user: { id, name: "Claimed", email: "claimed@northeastern.edu", role }, expires: "2099-01-01" };
}

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

beforeEach(() => {
  auth.mockReset();
  findById.mockReset();
  findById.mockResolvedValue(row);
  auth.mockResolvedValue(sessionFor("USER"));
  vi.restoreAllMocks();
});

describe("getCurrentUser (database is the source of truth)", () => {
  it("returns the user built from the database row (US-02 AC1)", async () => {
    expect(await getCurrentUser()).toEqual({
      id: "u1",
      name: "Sam",
      email: "sam@northeastern.edu",
      role: "USER",
    });
    expect(findById).toHaveBeenCalledWith("u1");
  });

  it("never exposes passwordHash or status (security)", async () => {
    const user = await getCurrentUser();
    expect(user).not.toHaveProperty("passwordHash");
    expect(user).not.toHaveProperty("status");
  });

  it("returns null and skips the database when there is no session (US-02 AC4)", async () => {
    auth.mockResolvedValue(null);
    expect(await getCurrentUser()).toBeNull();
    expect(findById).not.toHaveBeenCalled();
  });

  it("returns null and skips the database when the session has no user id (US-02 AC4)", async () => {
    // Built by hand: sessionFor(role, undefined) would fall back to its default id "u1".
    auth.mockResolvedValue({
      user: { name: "Claimed", email: "claimed@northeastern.edu", role: "USER" },
      expires: "2099-01-01",
    });
    expect(await getCurrentUser()).toBeNull();
    expect(findById).not.toHaveBeenCalled();
  });

  it("returns null when the user no longer exists (US-02 AC4)", async () => {
    findById.mockResolvedValue(null);
    expect(await getCurrentUser()).toBeNull();
  });

  it("returns null for a user suspended after signing in (US-02 AC5)", async () => {
    findById.mockResolvedValue({ ...row, status: "SUSPENDED" });
    expect(await getCurrentUser()).toBeNull();
  });

  it("does not trust a stale ADMIN claim when the database says USER (security)", async () => {
    auth.mockResolvedValue(sessionFor("ADMIN"));
    expect(await getCurrentUser()).toMatchObject({ role: "USER" });
  });

  it("uses the database name and email, not the session claims (security)", async () => {
    expect(await getCurrentUser()).toMatchObject({ name: "Sam", email: "sam@northeastern.edu" });
  });

  it("fails closed and never throws when the database lookup fails (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    findById.mockRejectedValue(new Error("password=hunter2 postgres://secret@host"));
    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("does not log secrets or the error message when the lookup fails (security)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    findById.mockRejectedValue(new Error("password=hunter2 postgres://secret@host"));
    await getCurrentUser();
    expect(spy).toHaveBeenCalled();
    for (const args of spy.mock.calls) {
      for (const arg of args) {
        const forms = [String(arg), JSON.stringify(arg) ?? ""];
        if (arg instanceof Error) forms.push(arg.message, arg.stack ?? "");
        for (const form of forms) {
          expect(form).not.toContain("hunter2");
          expect(form).not.toContain("secret");
          expect(form).not.toContain("postgres://");
        }
      }
    }
  });
});

describe("requireUser", () => {
  it("returns the user when signed in (US-02 AC1)", async () => {
    expect(await requireUser()).toMatchObject({ id: "u1", role: "USER" });
  });

  it("throws HttpError 401 UNAUTHENTICATED when signed out (US-02 AC4)", async () => {
    auth.mockResolvedValue(null);
    const error = await catchError(requireUser());
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });

  it("throws 401 for a suspended user with a still-valid session (US-02 AC5)", async () => {
    findById.mockResolvedValue({ ...row, status: "SUSPENDED" });
    expect(await catchError(requireUser())).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });
});

describe("requireAdmin", () => {
  it("throws 401 when signed out (US-02 AC4)", async () => {
    auth.mockResolvedValue(null);
    expect(await catchError(requireAdmin())).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });

  it("throws 403 FORBIDDEN when the database role is USER even if the session says ADMIN (security)", async () => {
    auth.mockResolvedValue(sessionFor("ADMIN"));
    expect(await catchError(requireAdmin())).toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("returns the user when the database role is ADMIN (security)", async () => {
    auth.mockResolvedValue(sessionFor("USER"));
    findById.mockResolvedValue({ ...row, id: "u1", role: "ADMIN" });
    expect(await requireAdmin()).toMatchObject({ role: "ADMIN" });
  });
});
