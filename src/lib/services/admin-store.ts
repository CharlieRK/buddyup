import type { PrismaClient } from "@/generated/prisma/client";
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

// TODO(#1): bind this to the real database once `src/lib/db.ts` exists (Haoran, issue #1).
// Until then this FAILS CLOSED: the admin API answers a generic 500 and /admin shows its error
// state; there is no fake data. Sketch of the binding (needs `export const db` = PrismaClient):
//
//   import { db } from "@/lib/db";
//   import type { Prisma } from "@/generated/prisma/client";
//
//   function makeTx(c: Prisma.TransactionClient): AdminTx {
//     return {
//       findReport: (id) => c.report.findUnique({
//         where: { id }, select: { id: true, targetType: true, targetId: true, status: true } }),
//       resolveReport: async (id, status, resolvedById) =>
//         (await c.report.updateMany({ where: { id, status: "OPEN" }, data: { status, resolvedById } })).count === 1,
//       findActivity: (id) => c.activity.findUnique({ where: { id }, select: { id: true, status: true } }),
//       cancelActivity: async (id) =>
//         (await c.activity.updateMany({
//           where: { id, status: { in: ["OPEN", "FULL"] } }, data: { status: "CANCELLED" } })).count === 1,
//       findUser: (id) => c.user.findUnique({ where: { id }, select: { id: true, role: true, status: true } }),
//       setUserStatus: async (id, from, to) =>
//         (await c.user.updateMany({ where: { id, status: from, role: "USER" }, data: { status: to } })).count === 1,
//     };
//   }
//
//   const store: AdminStore = {
//     transaction: (fn, { isolation }) =>
//       db.$transaction((c) => fn(makeTx(c)), { isolationLevel: isolation, maxWait: 5000, timeout: 10000 }),
//     listOpenReports: async () => {
//       const rows = await db.report.findMany({
//         where: { status: "OPEN" }, orderBy: { createdAt: "desc" }, take: 200,
//         select: { id: true, targetType: true, targetId: true, reason: true, details: true, createdAt: true,
//                   reporter: { select: { id: true, name: true } } },
//       });
//       // Labels in two batched queries (no FK on targetId); a missing row gives null = "removed".
//       const activityIds = rows.filter((r) => r.targetType === "ACTIVITY").map((r) => r.targetId);
//       const userIds = rows.filter((r) => r.targetType === "USER").map((r) => r.targetId);
//       const [activities, users] = await Promise.all([
//         db.activity.findMany({ where: { id: { in: activityIds } }, select: { id: true, title: true } }),
//         db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }),
//       ]);
//       const titles = new Map(activities.map((a) => [a.id, a.title]));
//       const names = new Map(users.map((u) => [u.id, u.name]));
//       return rows.map((r) => ({
//         ...r,
//         targetLabel: (r.targetType === "ACTIVITY" ? titles : names).get(r.targetId) ?? null,
//       }));
//     },
//     getStats: async (since) => {
//       const [totalUsers, activitiesThisWeek, openReports, suspendedUsers] = await Promise.all([
//         db.user.count(), db.activity.count({ where: { createdAt: { gte: since } } }),
//         db.report.count({ where: { status: "OPEN" } }), db.user.count({ where: { status: "SUSPENDED" } }),
//       ]);
//       return { totalUsers, activitiesThisWeek, openReports, suspendedUsers };
//     },
//   };
//   export function getAdminStore(): AdminStore { return store; }
//
// Activity removal runs Serializable. Postgres only detects conflicts between Serializable
// transactions, so it is safe against join/approve (#10/#11, also Serializable) but every other
// writer of Activity.status (#8/#9 cancel, edit, complete) must be Serializable too. A REAL-database
// test is still required: remove vs approve-last-spot, two admins on one report, suspend vs
// sign-in. The fakes in the unit tests emulate rollback and CAS but cannot prove isolation.
export function getAdminStore(): AdminStore {
  throw new Error("Admin store is not configured: the database is not wired up yet (TODO #1).");
}

// TODO(#1): stub for the red tests; the binding replaces it.
export function createAdminStore(client: PrismaClient): AdminStore {
  void client;
  throw new Error("not implemented");
}
