// @vitest-environment node
// The four database-backed stores (join requests, reports, admin, profile) against a real,
// throwaway Postgres (#1). The unit tests use fakes, which can't prove atomicity or isolation, so
// the concurrency rules from the store contracts are checked here with parallel calls.
// Skipped unless TEST_DATABASE_URL is set. Every test deletes all rows: never point it at dev or
// production (the guard below refuses anything that isn't clearly a test database).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { assertThrowawayDatabase, migrateThrowawayDatabase } from "@/lib/test-db/throwaway-database";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

// The services import the session module, which loads Auth.js; these tests pass the user directly.
vi.mock("@/auth", () => ({ auth: async () => null }));

type Services = {
  joinRequests: typeof import("@/lib/services/join-requests");
  reports: typeof import("@/lib/services/reports");
  admin: typeof import("@/lib/services/admin");
  users: typeof import("@/lib/services/users");
  profileStore: typeof import("@/lib/services/profile-store");
};

function statusOf(result: PromiseSettledResult<unknown>): number | "ok" {
  if (result.status === "fulfilled") return "ok";
  const reason: unknown = result.reason;
  if (typeof reason === "object" && reason !== null && "status" in reason && typeof reason.status === "number") {
    return reason.status;
  }
  throw reason;
}

describe.skipIf(!TEST_DATABASE_URL)("database-backed stores (#1)", () => {
  let db: PrismaClient;
  let s: Services;

  beforeAll(async () => {
    const url = assertThrowawayDatabase(process.env);
    migrateThrowawayDatabase(url);
    // The stores use the shared client from lib/db, which reads DATABASE_URL when it is first
    // imported. Point it at the test database (already checked above) before importing anything.
    process.env.DATABASE_URL = url;
    db = (await import("@/lib/db")).db;
    s = {
      joinRequests: await import("@/lib/services/join-requests"),
      reports: await import("@/lib/services/reports"),
      admin: await import("@/lib/services/admin"),
      users: await import("@/lib/services/users"),
      profileStore: await import("@/lib/services/profile-store"),
    };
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

  let counter = 0;
  async function createUser(overrides: { role?: "USER" | "ADMIN"; status?: "ACTIVE" | "SUSPENDED" } = {}) {
    counter += 1;
    return db.user.create({
      data: {
        email: `user${counter}@northeastern.edu`,
        name: `User ${counter}`,
        passwordHash: "not-a-real-hash",
        major: "Computer Science",
        ...overrides,
      },
    });
  }

  async function createActivity(hostId: string, capacity = 4) {
    return db.activity.create({
      data: {
        hostId,
        title: "Pickup basketball",
        category: "SPORTS",
        startTime: new Date(Date.now() + 86_400_000),
        location: "Marino Center",
        capacity,
      },
    });
  }

  function asAdmin(user: { id: string; name: string; email: string }) {
    return { id: user.id, name: user.name, email: user.email, role: "ADMIN" as const };
  }

  describe("join requests", () => {
    it("creates a request, lists it for the host without email, and for the requester (US-07, US-08)", async () => {
      const host = await createUser();
      const member = await createUser();
      const activity = await createActivity(host.id);

      const created = await s.joinRequests.requestToJoin(member, activity.id, { message: " hi " });
      expect(created).toMatchObject({ activityId: activity.id, status: "PENDING", message: "hi" });

      const forHost = await s.joinRequests.listRequestsForHost(host, activity.id);
      expect(forHost.requests).toHaveLength(1);
      expect(forHost.requests[0]?.requester).toEqual({
        id: member.id,
        name: member.name,
        major: "Computer Science",
        gradYear: null,
        interests: [],
      });
      expect(JSON.stringify(forHost)).not.toContain("@northeastern.edu");

      const mine = await s.joinRequests.listMyRequests(member);
      expect(mine.requested.map((item) => item.activity.id)).toEqual([activity.id]);
      expect(mine.joined).toEqual([]);
    });

    it("answers 409 for a duplicate request through the unique index", async () => {
      const host = await createUser();
      const member = await createUser();
      const activity = await createActivity(host.id);
      await s.joinRequests.requestToJoin(member, activity.id, {});

      await expect(s.joinRequests.requestToJoin(member, activity.id, {})).rejects.toMatchObject({
        status: 409,
        code: "DUPLICATE_REQUEST",
      });
    });

    it("keeps the original createdAt when a withdrawn request is reopened (US-07)", async () => {
      const host = await createUser();
      const member = await createUser();
      const activity = await createActivity(host.id);
      const first = await s.joinRequests.requestToJoin(member, activity.id, {});
      await s.joinRequests.withdrawRequest(member, first.id);

      const reopened = await s.joinRequests.requestToJoin(member, activity.id, { message: "again" });
      expect(reopened).toMatchObject({ id: first.id, status: "PENDING", message: "again", createdAt: first.createdAt });
    });

    it("approving the last spot marks the activity FULL in the same transaction (US-08)", async () => {
      const host = await createUser();
      const member = await createUser();
      const activity = await createActivity(host.id, 2);
      const request = await s.joinRequests.requestToJoin(member, activity.id, {});

      const decision = await s.joinRequests.changeRequestStatus(host, request.id, "APPROVED");
      expect(decision.activity).toMatchObject({ spotsTaken: 2, status: "FULL" });
      expect((await db.activity.findUniqueOrThrow({ where: { id: activity.id } })).status).toBe("FULL");
    });

    it("lets only one of two simultaneous approvals take the last spot (concurrency)", async () => {
      const host = await createUser();
      const [a, b] = [await createUser(), await createUser()];
      const activity = await createActivity(host.id, 2);
      const ra = await s.joinRequests.requestToJoin(a, activity.id, {});
      const rb = await s.joinRequests.requestToJoin(b, activity.id, {});

      const results = await Promise.allSettled([
        s.joinRequests.changeRequestStatus(host, ra.id, "APPROVED"),
        s.joinRequests.changeRequestStatus(host, rb.id, "APPROVED"),
      ]);

      expect(results.map(statusOf).sort()).toEqual([409, "ok"]);
      expect(await db.joinRequest.count({ where: { activityId: activity.id, status: "APPROVED" } })).toBe(1);
      expect((await db.activity.findUniqueOrThrow({ where: { id: activity.id } })).status).toBe("FULL");
    });

    it("lets only one of two simultaneous identical requests through (concurrency)", async () => {
      const host = await createUser();
      const member = await createUser();
      const activity = await createActivity(host.id);

      const results = await Promise.allSettled([
        s.joinRequests.requestToJoin(member, activity.id, {}),
        s.joinRequests.requestToJoin(member, activity.id, {}),
      ]);

      expect(results.map(statusOf).sort()).toEqual([409, "ok"]);
      expect(await db.joinRequest.count({ where: { activityId: activity.id } })).toBe(1);
    });

    it("never lets a user go past 20 pending requests with two simultaneous requests (concurrency)", async () => {
      const host = await createUser();
      const member = await createUser();
      for (let i = 0; i < 19; i += 1) {
        const activity = await createActivity(host.id);
        await db.joinRequest.create({ data: { activityId: activity.id, userId: member.id } });
      }
      const [x, y] = [await createActivity(host.id), await createActivity(host.id)];

      const results = await Promise.allSettled([
        s.joinRequests.requestToJoin(member, x.id, {}),
        s.joinRequests.requestToJoin(member, y.id, {}),
      ]);

      expect(results.map(statusOf).sort()).toEqual([409, "ok"]);
      expect(await db.joinRequest.count({ where: { userId: member.id, status: "PENDING" } })).toBe(20);
    });
  });

  describe("reports", () => {
    it("files a report, then answers 409 for the same report again", async () => {
      const reporter = await createUser();
      const host = await createUser();
      const activity = await createActivity(host.id);
      const input = { targetType: "ACTIVITY" as const, targetId: activity.id, reason: "SPAM" as const };

      await expect(s.reports.createReport(reporter, input)).resolves.toMatchObject({ status: "OPEN" });
      await expect(s.reports.createReport(reporter, input)).rejects.toMatchObject({ status: 409 });
    });

    it("answers 409 for two simultaneous identical reports, keeping one row (concurrency)", async () => {
      const reporter = await createUser();
      const target = await createUser();
      const input = { targetType: "USER" as const, targetId: target.id, reason: "HARASSMENT" as const };

      const results = await Promise.allSettled([
        s.reports.createReport(reporter, input),
        s.reports.createReport(reporter, input),
      ]);

      expect(results.map(statusOf).sort()).toEqual([409, "ok"]);
      expect(await db.report.count()).toBe(1);
    });
  });

  describe("admin", () => {
    it("lists open reports with a null label for a deleted target, and counts stats (US-13)", async () => {
      const admin = await createUser({ role: "ADMIN" });
      const reporter = await createUser();
      const suspended = await createUser({ status: "SUSPENDED" });
      await db.report.create({
        data: { reporterId: reporter.id, targetType: "ACTIVITY", targetId: "deleted-activity", reason: "SPAM" },
      });
      await db.report.create({
        data: { reporterId: reporter.id, targetType: "USER", targetId: suspended.id, reason: "OTHER", details: "x" },
      });

      const reports = await s.admin.listOpenReports(asAdmin(admin));
      expect(reports.map((r) => r.target)).toEqual(
        expect.arrayContaining([
          { label: null, removed: true },
          { label: suspended.name, removed: false },
        ]),
      );

      const stats = await s.admin.getAdminStats(asAdmin(admin));
      expect(stats).toEqual({ totalUsers: 3, activitiesThisWeek: 0, openReports: 2, suspendedUsers: 1 });
    });

    it("removing a reported activity cancels it and resolves the report (US-13)", async () => {
      const admin = await createUser({ role: "ADMIN" });
      const reporter = await createUser();
      const host = await createUser();
      const activity = await createActivity(host.id);
      const report = await db.report.create({
        data: { reporterId: reporter.id, targetType: "ACTIVITY", targetId: activity.id, reason: "UNSAFE" },
      });

      await s.admin.resolveReport(asAdmin(admin), report.id, { action: "REMOVE_ACTIVITY" });

      expect((await db.activity.findUniqueOrThrow({ where: { id: activity.id } })).status).toBe("CANCELLED");
      expect(await db.report.findUniqueOrThrow({ where: { id: report.id } })).toMatchObject({
        status: "ACTIONED",
        resolvedById: admin.id,
      });
    });

    it("lets only one of two admins resolve the same report (concurrency)", async () => {
      const [first, second] = [await createUser({ role: "ADMIN" }), await createUser({ role: "ADMIN" })];
      const reporter = await createUser();
      const target = await createUser();
      const report = await db.report.create({
        data: { reporterId: reporter.id, targetType: "USER", targetId: target.id, reason: "SPAM" },
      });

      const results = await Promise.allSettled([
        s.admin.resolveReport(asAdmin(first), report.id, { action: "DISMISS" }),
        s.admin.resolveReport(asAdmin(second), report.id, { action: "SUSPEND_USER" }),
      ]);

      expect(results.map(statusOf).sort()).toEqual([409, "ok"]);
      const after = await db.report.findUniqueOrThrow({ where: { id: report.id } });
      const suspended = (await db.user.findUniqueOrThrow({ where: { id: target.id } })).status === "SUSPENDED";
      // The winner's action and only the winner's action happened.
      expect(after.status).toBe(suspended ? "ACTIONED" : "DISMISSED");
    });

    it("never leaves an approved member above capacity when removal races an approval (concurrency)", async () => {
      const admin = await createUser({ role: "ADMIN" });
      const host = await createUser();
      const member = await createUser();
      const activity = await createActivity(host.id, 2);
      const request = await s.joinRequests.requestToJoin(member, activity.id, {});
      const report = await db.report.create({
        data: { reporterId: member.id, targetType: "ACTIVITY", targetId: activity.id, reason: "UNSAFE" },
      });

      await Promise.allSettled([
        s.joinRequests.changeRequestStatus(host, request.id, "APPROVED"),
        s.admin.resolveReport(asAdmin(admin), report.id, { action: "REMOVE_ACTIVITY" }),
      ]);

      // Either order is a valid serial history; a FULL status after cancellation is not.
      const final = await db.activity.findUniqueOrThrow({ where: { id: activity.id } });
      expect(["CANCELLED", "FULL"]).toContain(final.status);
      if (final.status === "FULL") {
        expect((await db.report.findUniqueOrThrow({ where: { id: report.id } })).status).toBe("OPEN");
      }
    });
  });

  describe("profile", () => {
    it("reads and updates the signed-in user's profile without the password hash (US-02)", async () => {
      const user = await createUser();
      const me = { id: user.id, name: user.name, email: user.email, role: "USER" as const };

      const updated = await s.users.updateMyProfile(me, { major: "Design", interests: ["climbing"] });
      expect(updated).toMatchObject({ id: user.id, major: "Design", interests: ["climbing"], email: user.email });

      const record = await s.profileStore.getProfileStore().findProfile(user.id);
      expect(record).not.toHaveProperty("passwordHash");
      expect(record).not.toHaveProperty("role");
    });

    it("refuses to update a suspended user's profile (single status-scoped statement)", async () => {
      const user = await createUser({ status: "SUSPENDED" });
      await expect(s.profileStore.getProfileStore().updateProfile(user.id, { name: "Changed" })).resolves.toBeNull();
      expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe(user.name);
    });
  });
});
