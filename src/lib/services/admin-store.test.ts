// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { createAdminStore, getAdminStore } from "@/lib/services/admin-store";

describe("getAdminStore", () => {
  it("returns the database-backed store (#1)", () => {
    expect(getAdminStore()).toEqual(
      expect.objectContaining({
        transaction: expect.any(Function),
        listOpenReports: expect.any(Function),
        getStats: expect.any(Function),
      }),
    );
  });

  it("still fails closed without DATABASE_URL: the first query rejects (security)", async () => {
    // lib/db reads DATABASE_URL when it is first imported, so re-import it with the variable empty.
    vi.stubEnv("DATABASE_URL", "");
    vi.resetModules();
    const fresh = await import("@/lib/services/admin-store");
    await expect(fresh.getAdminStore().listOpenReports()).rejects.toThrow(/DATABASE_URL/);
    vi.unstubAllEnvs();
  });
});

describe("createAdminStore", () => {
  it("passes the isolation level and explicit timeouts to the interactive transaction", async () => {
    const $transaction = vi.fn(async (fn: (client: unknown) => Promise<unknown>) => fn({}));
    const store = createAdminStore({ $transaction } as unknown as PrismaClient);
    await store.transaction(async () => "done", { isolation: "Serializable" });
    expect($transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
      maxWait: 5_000,
      timeout: 10_000,
    });
  });

  it("labels a deleted target as null and selects only the reporter's id and name", async () => {
    const createdAt = new Date("2026-12-01T12:00:00Z");
    const reportFindMany = vi.fn(async () => [
      {
        id: "r1",
        targetType: "ACTIVITY",
        targetId: "gone",
        reason: "SPAM",
        details: null,
        createdAt,
        reporter: { id: "u1", name: "Ana" },
      },
      {
        id: "r2",
        targetType: "USER",
        targetId: "u2",
        reason: "OTHER",
        details: "x",
        createdAt,
        reporter: { id: "u1", name: "Ana" },
      },
    ]);
    const client = {
      report: { findMany: reportFindMany },
      activity: { findMany: vi.fn(async () => []) },
      user: { findMany: vi.fn(async () => [{ id: "u2", name: "Bo" }]) },
    };
    const rows = await createAdminStore(client as unknown as PrismaClient).listOpenReports();
    expect(rows.map((row) => row.targetLabel)).toEqual([null, "Bo"]);
    expect(reportFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: "OPEN" },
        orderBy: { createdAt: "desc" },
        select: expect.objectContaining({ reporter: { select: { id: true, name: true } } }),
      }),
    );
  });
});
