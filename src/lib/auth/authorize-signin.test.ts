// @vitest-environment node
import { CredentialsSignin } from "next-auth";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AccountSuspendedError,
  authorizeForSignIn,
  checkCredentials,
  DUMMY_PASSWORD_HASH,
} from "@/lib/auth/authorize";
import { BCRYPT_COST, hashPassword, verifyPassword } from "@/lib/auth/password";
import type { StoredUser, UserStore } from "@/lib/auth/user-store";

// The real "next-auth" entry cannot be loaded by Node ESM under Vitest (it imports "next/server"
// without an extension). Re-export the real CredentialsSignin class from @auth/core instead.
vi.mock("next-auth", async () => {
  const { CredentialsSignin } = await import("@auth/core/errors");
  return { CredentialsSignin };
});

vi.mock("@/lib/auth/password", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/password")>();
  return { ...actual, verifyPassword: vi.fn(actual.verifyPassword) };
});

const PASSWORD = "correct horse";
const findByEmail = vi.fn<UserStore["findByEmail"]>();
const create = vi.fn<UserStore["create"]>();
const store: UserStore = { findByEmail, create };

let active: StoredUser;
let suspended: StoredUser;

beforeAll(async () => {
  const passwordHash = await hashPassword(PASSWORD);
  active = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER", status: "ACTIVE", passwordHash };
  suspended = { ...active, id: "u2", status: "SUSPENDED" };
});

beforeEach(() => {
  findByEmail.mockReset();
  create.mockReset();
  findByEmail.mockResolvedValue(active);
  vi.mocked(verifyPassword).mockClear();
});

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("DUMMY_PASSWORD_HASH", () => {
  it("is a well-formed bcrypt hash (security)", () => {
    expect(DUMMY_PASSWORD_HASH).toMatch(/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/);
  });

  it("uses the same cost as real password hashes so timing matches (security)", () => {
    expect(Number(DUMMY_PASSWORD_HASH.split("$")[2])).toBe(BCRYPT_COST);
  });
});

describe("checkCredentials", () => {
  it("returns ok with the user for correct credentials (US-02 AC1)", async () => {
    expect(await checkCredentials({ email: active.email, password: PASSWORD }, store)).toEqual({
      status: "ok",
      user: { id: "u1", name: "Ada", email: active.email, role: "USER" },
    });
  });

  it("never returns passwordHash or status (security)", async () => {
    const result = await checkCredentials({ email: active.email, password: PASSWORD }, store);
    expect(JSON.stringify(result)).not.toContain("passwordHash");
    expect(JSON.stringify(result)).not.toContain("ACTIVE");
  });

  it("returns invalid for a wrong password (US-02 AC2)", async () => {
    expect(await checkCredentials({ email: active.email, password: "nope nope" }, store)).toEqual({
      status: "invalid",
    });
  });

  it("returns invalid for an unknown email (US-02 AC2)", async () => {
    findByEmail.mockResolvedValue(null);
    expect(await checkCredentials({ email: "x@northeastern.edu", password: PASSWORD }, store)).toEqual({
      status: "invalid",
    });
  });

  it("still verifies a password against the dummy hash for an unknown email (security)", async () => {
    findByEmail.mockResolvedValue(null);
    await checkCredentials({ email: "x@northeastern.edu", password: PASSWORD }, store);
    expect(verifyPassword).toHaveBeenCalledWith(PASSWORD, DUMMY_PASSWORD_HASH);
  });

  it("returns invalid for bad input (US-02 AC2)", async () => {
    expect(await checkCredentials({}, store)).toEqual({ status: "invalid" });
    expect(await checkCredentials(undefined, store)).toEqual({ status: "invalid" });
  });

  it("returns invalid when the store throws (security)", async () => {
    findByEmail.mockRejectedValue(new Error("db down"));
    expect(await checkCredentials({ email: active.email, password: PASSWORD }, store)).toEqual({
      status: "invalid",
    });
  });

  it("returns suspended only for a suspended user with the correct password (US-02 AC5)", async () => {
    findByEmail.mockResolvedValue(suspended);
    expect(await checkCredentials({ email: suspended.email, password: PASSWORD }, store)).toEqual({
      status: "suspended",
    });
  });

  it("returns invalid for a suspended user with a wrong password, giving no hint (US-02 AC5)", async () => {
    findByEmail.mockResolvedValue(suspended);
    expect(await checkCredentials({ email: suspended.email, password: "wrong wrong" }, store)).toEqual({
      status: "invalid",
    });
  });
});

describe("AccountSuspendedError", () => {
  it("is a CredentialsSignin error with code account_suspended (US-02 AC5)", () => {
    const error = new AccountSuspendedError();
    expect(error).toBeInstanceOf(CredentialsSignin);
    expect(error.code).toBe("account_suspended");
  });
});

describe("authorizeForSignIn", () => {
  it("returns the user without passwordHash or status (US-02 AC1)", async () => {
    const result = await authorizeForSignIn({ email: active.email, password: PASSWORD }, store);
    expect(result).toEqual({ id: "u1", name: "Ada", email: active.email, role: "USER" });
    expect(result).not.toHaveProperty("passwordHash");
    expect(result).not.toHaveProperty("status");
  });

  it("returns null for wrong credentials (US-02 AC2)", async () => {
    expect(await authorizeForSignIn({ email: active.email, password: "nope nope" }, store)).toBeNull();
  });

  it("returns null for an unknown email (US-02 AC2)", async () => {
    findByEmail.mockResolvedValue(null);
    expect(await authorizeForSignIn({ email: "x@northeastern.edu", password: PASSWORD }, store)).toBeNull();
  });

  it("returns null for a suspended user with a wrong password (US-02 AC5)", async () => {
    findByEmail.mockResolvedValue(suspended);
    expect(await authorizeForSignIn({ email: suspended.email, password: "wrong wrong" }, store)).toBeNull();
  });

  it("throws AccountSuspendedError for a suspended user with the correct password (US-02 AC5)", async () => {
    findByEmail.mockResolvedValue(suspended);
    const error = await catchError(
      authorizeForSignIn({ email: suspended.email, password: PASSWORD }, store),
    );
    expect(error).toBeInstanceOf(AccountSuspendedError);
  });
});
