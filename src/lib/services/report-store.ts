import type { PrismaClient } from "@/generated/prisma/client";
export type ReportTargetType = "ACTIVITY" | "USER";
export type ReportReason = "SPAM" | "HARASSMENT" | "UNSAFE" | "OTHER";
export type ReportStatus = "OPEN" | "DISMISSED" | "ACTIONED";

// Mirrors the Prisma `Report` model. The target is referenced by id only (no foreign key), so a
// report stays reviewable and resolvable after its activity or user is deleted. T10 (admin) must
// treat a missing target as "target removed", not as an error.
export type ReportRecord = {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  resolvedById: string | null;
  createdAt: Date;
};

// ownerId is the user themself for a USER target and the host for an ACTIVITY target.
export type ReportableTarget = { id: string; ownerId: string };

export type NewReport = {
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string | null;
};

// CONTRACT for the real binding (needs `export const db` = PrismaClient in lib/db.ts, #1):
// - findTarget returns the target whatever its status (CANCELLED / COMPLETED activities and
//   SUSPENDED users are still reportable); null only when the row does not exist.
// - findReport is only a friendly early answer. The unique index (reporterId, targetType,
//   targetId) is the real guard: createReport must let its violation surface as an error with
//   code "P2002"; the service maps it to 409 ALREADY_REPORTED.
// - Reporter identity and details are admin-only data. No public API may select them.
// T10 adds to this type: listOpen, a compare-and-set resolve (UPDATE ... WHERE id = ? AND status
// = 'OPEN', null when no row matched), and stats.
export type ReportStore = {
  findTarget(type: ReportTargetType, id: string): Promise<ReportableTarget | null>;
  // Existence check only: returns the id, never details or reporter data.
  findReport(reporterId: string, type: ReportTargetType, id: string): Promise<{ id: string } | null>;
  createReport(data: NewReport): Promise<ReportRecord>;
};

// Replace the body of getReportStore() with, once lib/db.ts exists:
//   const client = db;
//   const store: ReportStore = {
//     findTarget: async (type, id) => {
//       if (type === "ACTIVITY") {
//         const row = await client.activity.findUnique({ where: { id }, select: { id: true, hostId: true } });
//         return row ? { id: row.id, ownerId: row.hostId } : null;
//       }
//       const row = await client.user.findUnique({ where: { id }, select: { id: true } });
//       return row ? { id: row.id, ownerId: row.id } : null;
//     },
//     findReport: (reporterId, targetType, targetId) =>
//       client.report.findUnique({
//         where: { reporterId_targetType_targetId: { reporterId, targetType, targetId } },
//         select: { id: true },
//       }),
//     createReport: (data) => client.report.create({ data }), // P2002 propagates
//   };
//   export function getReportStore(): ReportStore { return store; }
export function getReportStore(): ReportStore {
  throw new Error("Report store is not configured: the database is not wired up yet (TODO #1).");
}

// TODO(#1): stub for the red tests; the binding replaces it.
export function createReportStore(client: PrismaClient): ReportStore {
  void client;
  throw new Error("not implemented");
}
