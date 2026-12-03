// @vitest-environment node
// Runs against a real, throwaway Postgres database (#1 AC5). Skipped unless TEST_DATABASE_URL is
// set, so `npm test` stays a pure unit run. Never point TEST_DATABASE_URL at dev or production:
// every test here deletes all rows.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { assertThrowawayDatabase, migrateThrowawayDatabase } from "@/lib/test-db/throwaway-database";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

describe.skipIf(!TEST_DATABASE_URL)("database schema and migrations (#1)", () => {
  let db: PrismaClient;

  beforeAll(async () => {
    // Refuse anything that isn't clearly a throwaway test database BEFORE touching it: every test
    // below deletes all rows (review on #36).
    const url = assertThrowawayDatabase(process.env);
    // Apply the committed migrations exactly as CI and Vercel will.
    migrateThrowawayDatabase(url);
    const { createPrismaClient } = await import("@/lib/db");
    db = createPrismaClient(url);
  }, 60_000);

  beforeEach(async () => {
    // Children first, so foreign keys don't block the cleanup.
    await db.report.deleteMany();
    await db.message.deleteMany();
    await db.joinRequest.deleteMany();
    await db.activity.deleteMany();
    await db.user.deleteMany();
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  async function createUser(email: string) {
    return db.user.create({ data: { email, name: "Test User", passwordHash: "not-a-real-hash" } });
  }

  async function createActivity(hostId: string) {
    return db.activity.create({
      data: {
        hostId,
        title: "Pickup basketball",
        category: "SPORTS",
        startTime: new Date(Date.now() + 86_400_000),
        location: "Marino Center",
        capacity: 4,
      },
    });
  }

  it("creates every table from the initial migration with its defaults (#1 AC3)", async () => {
    const host = await createUser("host@northeastern.edu");
    const member = await createUser("member@northeastern.edu");
    const activity = await createActivity(host.id);
    const request = await db.joinRequest.create({ data: { activityId: activity.id, userId: member.id } });
    const message = await db.message.create({ data: { activityId: activity.id, senderId: host.id, body: "See you there" } });
    const report = await db.report.create({
      data: { reporterId: member.id, targetType: "ACTIVITY", targetId: activity.id, reason: "SPAM" },
    });

    expect(host).toMatchObject({ role: "USER", status: "ACTIVE", interests: [], major: null, gradYear: null });
    expect(activity.status).toBe("OPEN");
    expect(request.status).toBe("PENDING");
    expect(message.body).toBe("See you there");
    expect(report).toMatchObject({ status: "OPEN", resolvedById: null });
  });

  it("rejects a second account with the same email (P2002)", async () => {
    await createUser("dup@northeastern.edu");

    const error = await createUser("dup@northeastern.edu").catch((e: unknown) => e);

    expect(isUniqueViolation(error)).toBe(true);
  });

  it("rejects a second join request from the same user for the same activity (P2002)", async () => {
    const host = await createUser("host@northeastern.edu");
    const member = await createUser("member@northeastern.edu");
    const activity = await createActivity(host.id);
    await db.joinRequest.create({ data: { activityId: activity.id, userId: member.id } });

    const error = await db.joinRequest
      .create({ data: { activityId: activity.id, userId: member.id } })
      .catch((e: unknown) => e);

    expect(isUniqueViolation(error)).toBe(true);
  });

  it("rejects reporting the same target twice (P2002 on reporterId_targetType_targetId)", async () => {
    const reporter = await createUser("reporter@northeastern.edu");
    const target = await createUser("target@northeastern.edu");
    const data = { reporterId: reporter.id, targetType: "USER" as const, targetId: target.id, reason: "HARASSMENT" as const };
    await db.report.create({ data });

    const error = await db.report.create({ data }).catch((e: unknown) => e);

    expect(isUniqueViolation(error)).toBe(true);
    const found = await db.report.findUnique({
      where: { reporterId_targetType_targetId: { reporterId: reporter.id, targetType: "USER", targetId: target.id } },
    });
    expect(found?.reason).toBe("HARASSMENT");
  });

  it("deletes an activity's join requests and messages with it (cascade)", async () => {
    const host = await createUser("host@northeastern.edu");
    const member = await createUser("member@northeastern.edu");
    const activity = await createActivity(host.id);
    await db.joinRequest.create({ data: { activityId: activity.id, userId: member.id } });
    await db.message.create({ data: { activityId: activity.id, senderId: host.id, body: "Hi" } });

    await db.activity.delete({ where: { id: activity.id } });

    expect(await db.joinRequest.count()).toBe(0);
    expect(await db.message.count()).toBe(0);
  });
});
