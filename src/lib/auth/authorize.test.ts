// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { authorizeCredentials } from "@/lib/auth/authorize";
import { hashPassword } from "@/lib/auth/password";
import type { StoredUser, UserStore } from "@/lib/auth/user-store";

const PASSWORD = "correct horse";
const findByEmail = vi.fn<UserStore["findByEmail"]>();
const create = vi.fn<UserStore["create"]>();
const store: UserStore = { findByEmail, create };

let user: StoredUser;

beforeAll(async () => {
  user = {
    id: "u1",
    name: "Ada Lovelace",
    email: "ada@northeastern.edu",
    role: "USER",
    status: "ACTIVE",
    passwordHash: await hashPassword(PASSWORD),
  };
});

beforeEach(() => {
  findByEmail.mockReset();
  create.mockReset();
  findByEmail.mockResolvedValue(user);
});

describe("authorizeCredentials", () => {
  it("returns the user for correct credentials (US-01 AC5)", async () => {
    const result = await authorizeCredentials({ email: user.email, password: PASSWORD }, store);
    expect(result).toEqual({ id: "u1", name: "Ada Lovelace", email: user.email, role: "USER" });
  });

  it("looks the user up by the lowercase email (US-01 AC5)", async () => {
    await authorizeCredentials({ email: "  ADA@Northeastern.EDU ", password: PASSWORD }, store);
    expect(findByEmail).toHaveBeenCalledWith("ada@northeastern.edu");
  });

  it("never returns passwordHash or status (security)", async () => {
    const result = await authorizeCredentials({ email: user.email, password: PASSWORD }, store);
    expect(result).not.toHaveProperty("passwordHash");
    expect(result).not.toHaveProperty("status");
  });

  it.each([
    ["undefined", undefined],
    ["an empty object", {}],
    ["non-string values", { email: 1, password: { a: 1 } }],
    ["an empty password", { email: "ada@northeastern.edu", password: "" }],
  ])("returns null for %s (security)", async (_name, credentials) => {
    expect(await authorizeCredentials(credentials, store)).toBeNull();
  });

  it("returns null for an unknown email (security)", async () => {
    findByEmail.mockResolvedValue(null);
    expect(await authorizeCredentials({ email: "x@northeastern.edu", password: PASSWORD }, store)).toBeNull();
  });

  it("returns null for a wrong password (security)", async () => {
    expect(await authorizeCredentials({ email: user.email, password: "wrong password" }, store)).toBeNull();
  });

  it("returns null for a suspended user (security)", async () => {
    findByEmail.mockResolvedValue({ ...user, status: "SUSPENDED" });
    expect(await authorizeCredentials({ email: user.email, password: PASSWORD }, store)).toBeNull();
  });

  it("returns null for a password over 72 bytes (security)", async () => {
    expect(await authorizeCredentials({ email: user.email, password: "a".repeat(73) }, store)).toBeNull();
  });

  it("fails closed and never throws when the store throws (security)", async () => {
    findByEmail.mockRejectedValue(new Error("db down"));
    await expect(
      authorizeCredentials({ email: user.email, password: PASSWORD }, store),
    ).resolves.toBeNull();
  });
});
