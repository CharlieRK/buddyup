import { hash } from "bcryptjs";
import type { PrismaClient } from "@/generated/prisma/client";
import type { SeedData } from "@/lib/seed/seed-data";

export type SeedSummary = {
  users: number;
  activities: number;
  joinRequests: number;
  messages: number;
  reports: number;
};

// Same cost as real accounts (AGENTS.md §7: bcryptjs, cost >= 10).
const BCRYPT_COST = 10;

export async function hashSeedPassword(password: string): Promise<string> {
  return hash(password, BCRYPT_COST);
}

// Writes the seed in one transaction, so a failure leaves the database as it was. Safe to run
// again: every seed row has a fixed id and is reset to its seeded state, and rows that SEED accounts
// left on seed activities and accounts (for example during an E2E run) are removed. Rows created by
// any other account are never touched.
export async function seedDatabase(db: PrismaClient, data: SeedData, passwordHash: string): Promise<SeedSummary> {
  const userIds = data.users.map((user) => user.id);
  const activityIds = data.activities.map((activity) => activity.id);
  const seedTargets = [...userIds, ...activityIds];

  await db.$transaction(
    async (tx) => {
      // A seed email owned by a real account would otherwise be taken over (its password reset).
      const clashes = await tx.user.findMany({
        where: { email: { in: data.users.map((user) => user.email) }, id: { notIn: userIds } },
        select: { email: true },
      });
      if (clashes.length > 0) {
        const emails = clashes.map((clash) => clash.email).join(", ");
        throw new Error(`${emails} already exists but is not a seed account. Delete it or seed a fresh database.`);
      }

      for (const user of data.users) {
        const { id, ...fields } = user;
        await tx.user.upsert({
          where: { id },
          create: { id, ...fields, passwordHash },
          update: { ...fields, passwordHash },
        });
      }

      for (const activity of data.activities) {
        const { id, ...fields } = activity;
        await tx.activity.upsert({ where: { id }, create: activity, update: fields });
      }

      // Leftovers from test runs by seed accounts. Deleted before the upserts so the unique
      // (activityId, userId) and (reporterId, targetType, targetId) indexes can't clash.
      await tx.joinRequest.deleteMany({
        where: {
          userId: { in: userIds },
          activityId: { in: activityIds },
          id: { notIn: data.joinRequests.map((request) => request.id) },
        },
      });
      await tx.report.deleteMany({
        where: {
          reporterId: { in: userIds },
          targetId: { in: seedTargets },
          id: { notIn: data.reports.map((report) => report.id) },
        },
      });
      await tx.message.deleteMany({
        where: {
          senderId: { in: userIds },
          activityId: { in: activityIds },
          id: { notIn: data.messages.map((message) => message.id) },
        },
      });

      for (const request of data.joinRequests) {
        const { id, ...fields } = request;
        await tx.joinRequest.upsert({ where: { id }, create: request, update: fields });
      }
      for (const message of data.messages) {
        const { id, ...fields } = message;
        await tx.message.upsert({ where: { id }, create: message, update: fields });
      }
      for (const report of data.reports) {
        const { id, ...fields } = report;
        await tx.report.upsert({ where: { id }, create: report, update: fields });
      }
    },
    // Neon may need a moment to wake a sleeping compute; the seed is about 60 statements.
    { maxWait: 10_000, timeout: 60_000 },
  );

  return {
    users: data.users.length,
    activities: data.activities.length,
    joinRequests: data.joinRequests.length,
    messages: data.messages.length,
    reports: data.reports.length,
  };
}
