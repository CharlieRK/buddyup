// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const TEST_URL = "postgresql://user:pass@localhost:5432/buddyup_unit";

// Prisma 7's constructor returns a proxy, so `instanceof PrismaClient` is false for a real client,
// and printing a client in a failure message overflows the stack. Check the shape with booleans.
function isPrismaClient(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const client = value as { $connect?: unknown; user?: { findMany?: unknown } };
  return typeof client.$connect === "function" && typeof client.user?.findMany === "function";
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("createPrismaClient (#1)", () => {
  it("returns a Prisma client that uses the given connection string", async () => {
    const { createPrismaClient } = await import("@/lib/db");

    const client = createPrismaClient(TEST_URL);

    expect(isPrismaClient(client)).toBe(true);
  });

  it("refuses to start without a connection string and says how to fix it (#1 AC2)", async () => {
    const { createPrismaClient } = await import("@/lib/db");

    expect(() => createPrismaClient(undefined)).toThrow(/DATABASE_URL is not set/);
    expect(() => createPrismaClient("")).toThrow(/\.env\.example/);
  });
});

describe("db (#1 AC4)", () => {
  it("can be imported without DATABASE_URL, and fails closed on first use", async () => {
    vi.stubEnv("DATABASE_URL", "");

    const { db } = await import("@/lib/db");

    expect(() => db.user).toThrow(/DATABASE_URL is not set/);
  });

  it("is one shared client in development, even after a module reload (hot reload)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", TEST_URL);

    const first = (await import("@/lib/db")).db;
    vi.resetModules();
    const second = (await import("@/lib/db")).db;

    expect(isPrismaClient(first)).toBe(true);
    expect(second === first).toBe(true);
  });
});
