import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { TRANSACTION_LIMITS } from "@/lib/db-errors";
import type { ReportReason, ReportStatus, ReportTargetType } from "@/lib/services/report-store";

export type ModerationReport = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  status: ReportStatus;
};
export type ModerationActivity = { id: string; status: "OPEN" | "FULL" | "CANCELLED" | "COMPLETED" };
export type ModerationUser = { id: string; role: "USER" | "ADMIN"; status: "ACTIVE" | "SUSPENDED" };

// Admin-only row: the only place reporter identity and details are read.
export type OpenReportRow = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string | null;
  createdAt: Date;
  reporter: { id: string; name: string };
  // Activity title or user name; null when the target was deleted (Report.targetId has no FK).
  targetLabel: string | null;
};

export type AdminStats = {
  totalUsers: number;
  activitiesThisWeek: number;
  openReports: number;
  suspendedUsers: number;
};

// CONTRACT for the real binding. Every write is a single conditional statement (compare-and-set)
// that returns false when no row matched, so a concurrent admin can never be overwritten:
// - resolveReport:  UPDATE report SET status, resolvedById WHERE id = ? AND status = 'OPEN'
// - cancelActivity: UPDATE activity SET status = 'CANCELLED' WHERE id = ? AND status IN ('OPEN','FULL')
// - setUserStatus:  UPDATE user SET status = to WHERE id = ? AND status = from AND role = 'USER'
//   (the role filter re-checks inside the transaction that the target is not an admin).
// The service throws from inside the transaction callback whenever a step fails, so the binding
// MUST use an interactive $transaction: a thrown error rolls every earlier write back.
export type AdminTx = {
  findReport(id: string): Promise<ModerationReport | null>;
  resolveReport(id: string, status: "DISMISSED" | "ACTIONED", resolvedById: string): Promise<boolean>;
  findActivity(id: string): Promise<ModerationActivity | null>;
  cancelActivity(id: string): Promise<boolean>;
  findUser(id: string): Promise<ModerationUser | null>;
  setUserStatus(
    id: string,
    from: "ACTIVE" | "SUSPENDED",
    to: "ACTIVE" | "SUSPENDED",
  ): Promise<boolean>;
};

export type AdminStore = {
  transaction<T>(
    fn: (tx: AdminTx) => Promise<T>,
    options: { isolation: "ReadCommitted" | "RepeatableRead" | "Serializable" },
  ): Promise<T>;
  // OPEN reports only, newest first.
  listOpenReports(): Promise<OpenReportRow[]>;
  // activitiesThisWeek counts activities created at or after `since`.
  getStats(since: Date): Promise<AdminStats>;
};

function makeTx(c: Prisma.TransactionClient): AdminTx {
  return {
    findReport: (id) =>
      c.report.findUnique({ where: { id }, select: { id: true, targetType: true, targetId: true, status: true } }),
    resolveReport: async (id, status, resolvedById) =>
      (await c.report.updateMany({ where: { id, status: "OPEN" }, data: { status, resolvedById } })).count === 1,
    findActivity: (id) => c.activity.findUnique({ where: { id }, select: { id: true, status: true } }),
    cancelActivity: async (id) =>
      (
        await c.activity.updateMany({
          where: { id, status: { in: ["OPEN", "FULL"] } },
          data: { status: "CANCELLED" },
        })
      ).count === 1,
    findUser: (id) => c.user.findUnique({ where: { id }, select: { id: true, role: true, status: true } }),
    // The role filter re-checks inside the transaction that the target is not an admin.
    setUserStatus: async (id, from, to) =>
      (await c.user.updateMany({ where: { id, status: from, role: "USER" }, data: { status: to } })).count === 1,
  };
}

export function createAdminStore(client: PrismaClient): AdminStore {
  return {
    // Interactive transaction: a callback that throws rolls every earlier write back.
    transaction: async (fn, { isolation }) =>
      client.$transaction((c) => fn(makeTx(c)), { isolationLevel: isolation, ...TRANSACTION_LIMITS }),
    listOpenReports: async () => {
      const rows = await client.report.findMany({
        where: { status: "OPEN" },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: {
          id: true,
          targetType: true,
          targetId: true,
          reason: true,
          details: true,
          createdAt: true,
          reporter: { select: { id: true, name: true } },
        },
      });
      // Labels in two batched queries (Report.targetId has no FK); a missing row means "removed".
      const activityIds = rows.filter((r) => r.targetType === "ACTIVITY").map((r) => r.targetId);
      const userIds = rows.filter((r) => r.targetType === "USER").map((r) => r.targetId);
      const [activities, users] = await Promise.all([
        client.activity.findMany({ where: { id: { in: activityIds } }, select: { id: true, title: true } }),
        client.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }),
      ]);
      const titles = new Map(activities.map((a) => [a.id, a.title]));
      const names = new Map(users.map((u) => [u.id, u.name]));
      return rows.map((r) => ({
        ...r,
        targetLabel: (r.targetType === "ACTIVITY" ? titles : names).get(r.targetId) ?? null,
      }));
    },
    getStats: async (since) => {
      const [totalUsers, activitiesThisWeek, openReports, suspendedUsers] = await Promise.all([
        client.user.count(),
        client.activity.count({ where: { createdAt: { gte: since } } }),
        client.report.count({ where: { status: "OPEN" } }),
        client.user.count({ where: { status: "SUSPENDED" } }),
      ]);
      return { totalUsers, activitiesThisWeek, openReports, suspendedUsers };
    },
  };
}

let store: AdminStore | undefined;

// Bound to lib/db (#1). Without DATABASE_URL the first query rejects, so /admin still fails closed.
// Activity removal runs Serializable: Postgres only detects conflicts between Serializable
// transactions, so every other writer of Activity.status (#8/#9 cancel, edit, complete) must be
// Serializable too. stores.integration.test.ts covers removal vs approval and two admins on one report.
export function getAdminStore(): AdminStore {
  store ??= createAdminStore(db);
  return store;
}
