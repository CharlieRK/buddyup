// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { createProfileStore, getProfileStore } from "@/lib/services/profile-store";

describe("getProfileStore", () => {
  it("returns the database-backed store (#1)", () => {
    expect(getProfileStore()).toEqual(
      expect.objectContaining({ findProfile: expect.any(Function), updateProfile: expect.any(Function) }),
    );
  });

  it("still fails closed without DATABASE_URL: the first query rejects (security)", async () => {
    // lib/db reads DATABASE_URL when it is first imported, so re-import it with the variable empty.
    vi.stubEnv("DATABASE_URL", "");
    vi.resetModules();
    const fresh = await import("@/lib/services/profile-store");
    await expect(fresh.getProfileStore().findProfile("u1")).rejects.toThrow(/DATABASE_URL/);
    vi.unstubAllEnvs();
  });
});

describe("createProfileStore", () => {
  it("never selects passwordHash or role (security)", async () => {
    const findUnique = vi.fn(async () => null);
    const store = createProfileStore({ user: { findUnique } } as unknown as PrismaClient);
    await store.findProfile("u1");
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "u1" },
      select: { id: true, name: true, email: true, major: true, gradYear: true, interests: true, status: true },
    });
  });

  it("returns null when no ACTIVE user matched the update (P2025)", async () => {
    const update = vi.fn(async () => {
      throw Object.assign(new Error("No record found"), { code: "P2025" });
    });
    const store = createProfileStore({ user: { update } } as unknown as PrismaClient);
    await expect(store.updateProfile("u1", { name: "New" })).resolves.toBeNull();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "u1", status: "ACTIVE" } }));
  });

  it("rethrows any other database error", async () => {
    const update = vi.fn(async () => {
      throw Object.assign(new Error("boom"), { code: "P1001" });
    });
    const store = createProfileStore({ user: { update } } as unknown as PrismaClient);
    await expect(store.updateProfile("u1", { name: "New" })).rejects.toThrow("boom");
  });
});
