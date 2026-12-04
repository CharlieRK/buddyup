// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UserLookup } from "@/lib/auth/user-store";

const auth = vi.hoisted(() => vi.fn());
const findById = vi.hoisted(() => vi.fn());

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => ({ findById }) }));

import { getCurrentUser } from "@/lib/auth/session";

// Security review of #5: the per-request session lookup does not need the password hash, so its
// type must not include it (nothing secret should be loaded on every request). The typed lookup
// below only compiles once UserLookup.findById returns { id, name, email, role, status }.
const hashFreeLookup: UserLookup = {
  findById: async () => ({
    id: "u1",
    name: "Sam",
    email: "sam@northeastern.edu",
    role: "USER",
    status: "ACTIVE",
  }),
};

beforeEach(() => {
  auth.mockReset();
  findById.mockReset();
  auth.mockResolvedValue({ user: { id: "u1" }, expires: "2099-01-01" });
});

describe("session lookup without the password hash (security)", () => {
  it("accepts a lookup row that has no passwordHash (type contract)", async () => {
    expect(await hashFreeLookup.findById("u1")).not.toHaveProperty("passwordHash");
  });

  it("getCurrentUser works with a row that has no passwordHash (US-02 AC1)", async () => {
    findById.mockResolvedValue(await hashFreeLookup.findById("u1"));
    expect(await getCurrentUser()).toEqual({
      id: "u1",
      name: "Sam",
      email: "sam@northeastern.edu",
      role: "USER",
    });
  });

  it("still returns null for a suspended user in a hash-free row (US-02 AC5)", async () => {
    findById.mockResolvedValue({ id: "u1", name: "Sam", email: "sam@northeastern.edu", role: "USER", status: "SUSPENDED" });
    expect(await getCurrentUser()).toBeNull();
  });
});
