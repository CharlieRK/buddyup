// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { createJoinRequestStore, getJoinRequestStore } from "@/lib/services/join-request-store";

describe("getJoinRequestStore", () => {
  it("returns the database-backed store (#1)", () => {
    expect(getJoinRequestStore()).toEqual(
      expect.objectContaining({ transaction: expect.any(Function), listForUser: expect.any(Function) }),
    );
  });

  it("still fails closed without DATABASE_URL: the first query rejects (security)", async () => {
    // lib/db reads DATABASE_URL when it is first imported, so re-import it with the variable empty.
    vi.stubEnv("DATABASE_URL", "");
    vi.resetModules();
    const fresh = await import("@/lib/services/join-request-store");
    await expect(fresh.getJoinRequestStore().listForUser("u1")).rejects.toThrow(/DATABASE_URL/);
    vi.unstubAllEnvs();
  });
});

describe("createJoinRequestStore", () => {
  it("passes the isolation level and explicit timeouts to the interactive transaction", async () => {
    const $transaction = vi.fn(async (fn: (client: unknown) => Promise<unknown>) => fn({}));
    const store = createJoinRequestStore({ $transaction } as unknown as PrismaClient);
    await store.transaction(async () => "done", { isolation: "Serializable" });
    expect($transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
      maxWait: 5_000,
      timeout: 10_000,
    });
  });

  it("shows the host only the requester's profile summary, never email or passwordHash (security)", async () => {
    const findMany = vi.fn(async () => []);
    const $transaction = vi.fn(async (fn: (client: unknown) => Promise<unknown>) =>
      fn({ joinRequest: { findMany } }),
    );
    const store = createJoinRequestStore({ $transaction } as unknown as PrismaClient);
    await store.transaction((tx) => tx.listPendingForActivity("a1"), { isolation: "ReadCommitted" });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { activityId: "a1", status: "PENDING" },
        select: expect.objectContaining({
          user: { select: { id: true, name: true, major: true, gradYear: true, interests: true } },
        }),
      }),
    );
  });

  it("returns null when a compare-and-set update matched no row (P2025)", async () => {
    const update = vi.fn(async () => {
      throw Object.assign(new Error("No record found"), { code: "P2025" });
    });
    const $transaction = vi.fn(async (fn: (client: unknown) => Promise<unknown>) =>
      fn({ joinRequest: { update } }),
    );
    const store = createJoinRequestStore({ $transaction } as unknown as PrismaClient);
    const result = await store.transaction((tx) => tx.transitionRequest("r1", "PENDING", "APPROVED"), {
      isolation: "ReadCommitted",
    });
    expect(result).toBeNull();
    expect(update).toHaveBeenCalledWith({ where: { id: "r1", status: "PENDING" }, data: { status: "APPROVED" } });
  });

  it("keeps the original createdAt when reopening a withdrawn request (contract 5)", async () => {
    const update = vi.fn(async () => null);
    const $transaction = vi.fn(async (fn: (client: unknown) => Promise<unknown>) =>
      fn({ joinRequest: { update } }),
    );
    const store = createJoinRequestStore({ $transaction } as unknown as PrismaClient);
    await store.transaction((tx) => tx.reopenWithdrawnRequest("r1", "again"), { isolation: "Serializable" });
    expect(update).toHaveBeenCalledWith({
      where: { id: "r1", status: "WITHDRAWN" },
      data: { status: "PENDING", message: "again" },
    });
  });
});
