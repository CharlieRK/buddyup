// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { verifyPassword } from "@/lib/auth/password";
import type { UserStore } from "@/lib/auth/user-store";
import { createUser } from "@/lib/services/users";

const input = { name: "Ada Lovelace", email: "ada@northeastern.edu", password: "correct horse" };

const findByEmail = vi.fn<UserStore["findByEmail"]>();
const create = vi.fn<UserStore["create"]>();
const store: UserStore = { findByEmail, create };

beforeEach(() => {
  findByEmail.mockReset();
  create.mockReset();
  findByEmail.mockResolvedValue(null);
  create.mockImplementation(async (data) => ({ id: "u1", name: data.name, email: data.email }));
});

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("createUser", () => {
  it("stores a bcrypt hash, never the plain password (US-01 AC3)", async () => {
    await createUser(input, store);
    const data = create.mock.calls[0]?.[0];
    expect(data?.passwordHash).not.toBe(input.password);
    expect(data?.passwordHash.startsWith("$2")).toBe(true);
    expect(await verifyPassword(input.password, data?.passwordHash ?? "")).toBe(true);
  });

  it("creates the user and returns id, name and email (US-01 AC1)", async () => {
    const user = await createUser(input, store);
    expect(user).toEqual({ id: "u1", name: input.name, email: input.email });
    expect(create.mock.calls[0]?.[0]).toMatchObject({ name: input.name, email: input.email });
  });

  it("rejects a duplicate email with a clear error (US-01 AC4)", async () => {
    findByEmail.mockResolvedValue({
      id: "u0",
      name: "Other",
      email: input.email,
      role: "USER",
      status: "ACTIVE",
      passwordHash: "$2a$10$x",
    });
    const error = await catchError(createUser(input, store));
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({
      status: 409,
      code: "EMAIL_TAKEN",
      fields: { email: ["An account with this email already exists."] },
    });
    expect(create).not.toHaveBeenCalled();
    expect(findByEmail).toHaveBeenCalledWith(input.email);
  });

  it("maps a unique-constraint race (P2002) to the same 409 (US-01 AC4)", async () => {
    create.mockRejectedValue(Object.assign(new Error("x"), { code: "P2002" }));
    const error = await catchError(createUser(input, store));
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({
      status: 409,
      code: "EMAIL_TAKEN",
      fields: { email: ["An account with this email already exists."] },
    });
  });

  it("rethrows unexpected store errors (security)", async () => {
    const boom = new Error("db down");
    create.mockRejectedValue(boom);
    expect(await catchError(createUser(input, store))).toBe(boom);
  });

  it("never returns passwordHash even if the store does (security)", async () => {
    create.mockResolvedValue({
      id: "u1",
      name: input.name,
      email: input.email,
      passwordHash: "leak",
      role: "ADMIN",
    } as Awaited<ReturnType<UserStore["create"]>>);
    const user = await createUser(input, store);
    expect(Object.keys(user).sort()).toEqual(["email", "id", "name"]);
  });
});
