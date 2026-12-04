// @vitest-environment node
// Runs against a real, throwaway Postgres database. Skipped unless TEST_DATABASE_URL is set.
// Never point TEST_DATABASE_URL at dev or production: these tests delete every row, so the shared
// guard from #36 refuses anything not clearly a test database before touching it.
import { compare, hash } from "bcryptjs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { buildSeedData, SEED_ACTIVITY_ID } from "@/lib/seed/seed-data";
import { seedDatabase } from "@/lib/seed/seed-database";
import { assertThrowawayDatabase, migrateThrowawayDatabase } from "@/lib/test-db/throwaway-database";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PASSWORD = "seed-test-password";

describe.skipIf(!TEST_DATABASE_URL)("seedDatabase against a real database (#20)", () => {
  let db: PrismaClient;
  let passwordHash: string;

  beforeAll(async () => {
    const url = assertThrowawayDatabase(process.env);
    migrateThrowawayDatabase(url);
    const { createPrismaClient } = await import("@/lib/db");
    db = createPrismaClient(url);
    // Hashed here, not with hashSeedPassword (unit-tested separately), so setup never depends on
    // the code under test.
    passwordHash = await hash(PASSWORD, 10);
  }, 60_000);

  beforeEach(async () => {
    await db.report.deleteMany();
    await db.message.deleteMany();
    await db.joinRequest.deleteMany();
    await db.activity.deleteMany();
    await db.user.deleteMany();
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  async function counts() {
    return {
      users: await db.user.count(),
      activities: await db.activity.count(),
      joinRequests: await db.joinRequest.count(),
      messages: await db.message.count(),
      reports: await db.report.count(),
    };
  }

  it("writes every seed row (#20 AC1)", async () => {
    const data = buildSeedData(new Date());

    const summary = await seedDatabase(db, data, passwordHash);

    const expected = {
      users: data.users.length,
      activities: data.activities.length,
      joinRequests: data.joinRequests.length,
      messages: data.messages.length,
      reports: data.reports.length,
    };
    expect(await counts()).toEqual(expected);
    expect(summary).toEqual(expected);
  });

  it("is safe to run twice: same rows, no duplicates (#20 AC2)", async () => {
    await seedDatabase(db, buildSeedData(new Date()), passwordHash);
    const first = await counts();

    await seedDatabase(db, buildSeedData(new Date()), passwordHash);

    expect(await counts()).toEqual(first);
  });

  it("stores a bcrypt hash that matches the seed password, never the password itself", async () => {
    await seedDatabase(db, buildSeedData(new Date()), passwordHash);

    const student = await db.user.findUniqueOrThrow({ where: { email: "student@northeastern.edu" } });
    expect(student.passwordHash).not.toContain(PASSWORD);
    expect(await compare(PASSWORD, student.passwordHash)).toBe(true);
  });

  it("restores the seeded state after a test run changed it, so E2E can run again", async () => {
    const data = buildSeedData(new Date());
    await seedDatabase(db, data, passwordHash);
    const student = await db.user.findUniqueOrThrow({ where: { email: "student@northeastern.edu" } });
    // What admin.spec.ts and report.spec.ts do: suspend reported@, resolve the reports, report the
    // seeded activity, and request to join it.
    await db.user.update({ where: { email: "reported@northeastern.edu" }, data: { status: "SUSPENDED" } });
    await db.report.updateMany({ data: { status: "DISMISSED" } });
    await db.report.create({
      data: { reporterId: student.id, targetType: "ACTIVITY", targetId: SEED_ACTIVITY_ID, reason: "SPAM" },
    });
    await db.joinRequest.create({ data: { activityId: SEED_ACTIVITY_ID, userId: student.id } });

    await seedDatabase(db, data, passwordHash);

    expect((await db.user.findUniqueOrThrow({ where: { email: "reported@northeastern.edu" } })).status).toBe("ACTIVE");
    expect(await db.report.count({ where: { status: "OPEN" } })).toBe(data.reports.filter((r) => r.status === "OPEN").length);
    expect(await db.report.count({ where: { targetId: SEED_ACTIVITY_ID } })).toBe(0);
    expect(await db.joinRequest.count({ where: { activityId: SEED_ACTIVITY_ID, userId: student.id } })).toBe(0);
  });

  it("leaves rows created by non-seed accounts alone", async () => {
    await seedDatabase(db, buildSeedData(new Date()), passwordHash);
    const outsider = await db.user.create({
      data: { email: "real-student@northeastern.edu", name: "Real Student", passwordHash: "not-a-real-hash" },
    });
    const outsiderRequest = await db.joinRequest.create({ data: { activityId: SEED_ACTIVITY_ID, userId: outsider.id } });

    await seedDatabase(db, buildSeedData(new Date()), passwordHash);

    expect(await db.user.findUnique({ where: { id: outsider.id } })).not.toBeNull();
    expect(await db.joinRequest.findUnique({ where: { id: outsiderRequest.id } })).not.toBeNull();
  });

  it("refuses, with a clear message, when a seed email belongs to a non-seed account", async () => {
    await db.user.create({
      data: { email: "admin@northeastern.edu", name: "Someone else", passwordHash: "not-a-real-hash" },
    });

    await expect(seedDatabase(db, buildSeedData(new Date()), passwordHash)).rejects.toThrow(
      /admin@northeastern\.edu.*not a seed account/,
    );
  });
});
