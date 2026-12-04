// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { createReportStore, getReportStore } from "@/lib/services/report-store";

describe("getReportStore", () => {
  it("returns the database-backed store (#1)", () => {
    expect(getReportStore()).toEqual(
      expect.objectContaining({
        findTarget: expect.any(Function),
        findReport: expect.any(Function),
        createReport: expect.any(Function),
      }),
    );
  });

  it("still fails closed without DATABASE_URL: the first query rejects (security)", async () => {
    // lib/db reads DATABASE_URL when it is first imported, so re-import it with the variable empty.
    vi.stubEnv("DATABASE_URL", "");
    vi.resetModules();
    const fresh = await import("@/lib/services/report-store");
    await expect(fresh.getReportStore().findTarget("USER", "u1")).rejects.toThrow(/DATABASE_URL/);
    vi.unstubAllEnvs();
  });
});

describe("createReportStore", () => {
  it("uses the host as the owner of an activity target", async () => {
    const findUnique = vi.fn(async () => ({ id: "a1", hostId: "h1" }));
    const store = createReportStore({ activity: { findUnique } } as unknown as PrismaClient);
    await expect(store.findTarget("ACTIVITY", "a1")).resolves.toEqual({ id: "a1", ownerId: "h1" });
  });

  it("lets a unique violation surface as P2002 so the service answers 409", async () => {
    const create = vi.fn(async () => {
      throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
    });
    const store = createReportStore({ report: { create } } as unknown as PrismaClient);
    await expect(
      store.createReport({ reporterId: "u1", targetType: "USER", targetId: "u2", reason: "SPAM", details: null }),
    ).rejects.toMatchObject({ code: "P2002" });
  });
});
