import { HttpError } from "@/lib/api/http-error";
import { assertAdmin, type CurrentUser } from "@/lib/auth/session";
import {
  getAdminStore,
  type AdminStats,
  type AdminStore,
  type AdminTx,
  type OpenReportRow,
} from "@/lib/services/admin-store";
import { MAX_SERIALIZATION_ATTEMPTS } from "@/lib/services/join-request-policy";
import type { ReportReason, ReportTargetType } from "@/lib/services/report-store";
import type { ModerationAction, ResolveReportInput, UpdateUserStatusInput } from "@/lib/validation/admin";

export type { AdminStats } from "@/lib/services/admin-store";

// Admin-only view of a report. Reporter identity and details never leave the admin endpoints.
export type AdminReportDto = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  target: { label: string | null; removed: boolean };
  reason: ReportReason;
  details: string | null;
  reporter: { id: string; name: string };
  createdAt: string;
};

export type ResolvedReportDto = {
  id: string;
  status: "DISMISSED" | "ACTIONED";
  action: ModerationAction;
  resolvedById: string;
};

export type UserStatusDto = { id: string; status: "ACTIVE" | "SUSPENDED" };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const READ_COMMITTED = { isolation: "ReadCommitted" } as const;
const SERIALIZABLE = { isolation: "Serializable" } as const;

const invalidState = (message: string) => new HttpError(409, "INVALID_STATE", message);
const concurrentUpdate = () =>
  new HttpError(409, "CONCURRENT_UPDATE", "Someone else changed this at the same time. Reload and try again.");
const targetRemoved = () =>
  new HttpError(409, "TARGET_REMOVED", "The reported item no longer exists. Dismiss the report instead.");
const forbidden = (message: string) => new HttpError(403, "FORBIDDEN", message);

function toReportDto(row: OpenReportRow): AdminReportDto {
  // Field by field on purpose: whatever else the store returns is dropped.
  return {
    id: row.id,
    targetType: row.targetType,
    targetId: row.targetId,
    target: { label: row.targetLabel, removed: row.targetLabel === null },
    reason: row.reason,
    details: row.details,
    reporter: { id: row.reporter.id, name: row.reporter.name },
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listOpenReports(admin: CurrentUser | null): Promise<AdminReportDto[]> {
  assertAdmin(admin);
  const rows = await getAdminStore().listOpenReports();
  return [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map(toReportDto);
}

export async function getAdminStats(admin: CurrentUser | null, now: Date = new Date()): Promise<AdminStats> {
  assertAdmin(admin);
  const stats = await getAdminStore().getStats(new Date(now.getTime() - WEEK_MS));
  return {
    totalUsers: stats.totalUsers,
    activitiesThisWeek: stats.activitiesThisWeek,
    openReports: stats.openReports,
    suspendedUsers: stats.suspendedUsers,
  };
}

function isSerializationFailure(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
}

// Bounded retry on Postgres serialization conflicts (Prisma P2034); each attempt re-reads.
async function runSerializable<T>(store: AdminStore, fn: (tx: AdminTx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await store.transaction(fn, SERIALIZABLE);
    } catch (error) {
      if (!isSerializationFailure(error)) throw error;
      if (attempt >= MAX_SERIALIZATION_ATTEMPTS) throw concurrentUpdate();
    }
  }
}

async function removeActivity(tx: AdminTx, targetId: string): Promise<void> {
  const activity = await tx.findActivity(targetId);
  if (!activity) throw targetRemoved();
  if (activity.status === "COMPLETED") {
    throw invalidState("This activity already happened. Dismiss the report instead.");
  }
  if (activity.status === "CANCELLED") return;
  if (!(await tx.cancelActivity(targetId))) throw concurrentUpdate();
}

async function suspendReportedUser(tx: AdminTx, admin: CurrentUser, targetId: string): Promise<void> {
  if (targetId === admin.id) throw forbidden("You can't suspend yourself.");
  const user = await tx.findUser(targetId);
  if (!user) throw targetRemoved();
  if (user.role === "ADMIN") throw forbidden("You can't suspend another admin.");
  if (user.status === "SUSPENDED") return;
  if (!(await tx.setUserStatus(targetId, "ACTIVE", "SUSPENDED"))) throw concurrentUpdate();
}

// Everything happens inside one transaction and every failure THROWS from the callback, so a side
// effect (cancel, suspend) is rolled back if the report was resolved by someone else meanwhile.
// Sibling reports on the same target are deliberately left open for their own review.
export async function resolveReport(
  admin: CurrentUser | null,
  reportId: string,
  input: ResolveReportInput,
): Promise<ResolvedReportDto> {
  const actor = assertAdmin(admin);
  const { action } = input;
  const store = getAdminStore();

  const run = async (tx: AdminTx): Promise<ResolvedReportDto> => {
    const report = await tx.findReport(reportId);
    if (!report) throw new HttpError(404, "NOT_FOUND", "That report doesn't exist.");
    if (report.status !== "OPEN") throw invalidState("This report was already resolved.");

    if (action === "REMOVE_ACTIVITY" && report.targetType !== "ACTIVITY") {
      throw new HttpError(400, "VALIDATION_ERROR", "Only activity reports can remove an activity.", {
        action: ["Only activity reports can remove an activity."],
      });
    }
    if (action === "SUSPEND_USER" && report.targetType !== "USER") {
      throw new HttpError(400, "VALIDATION_ERROR", "Only user reports can suspend a user.", {
        action: ["Only user reports can suspend a user."],
      });
    }

    if (action === "REMOVE_ACTIVITY") await removeActivity(tx, report.targetId);
    if (action === "SUSPEND_USER") await suspendReportedUser(tx, actor, report.targetId);

    const status = action === "DISMISS" ? "DISMISSED" : "ACTIONED";
    if (!(await tx.resolveReport(report.id, status, actor.id))) {
      throw invalidState("This report was already resolved.");
    }
    return { id: report.id, status, action, resolvedById: actor.id };
  };

  return action === "REMOVE_ACTIVITY" ? runSerializable(store, run) : store.transaction(run, READ_COMMITTED);
}

// API-only (there is no reactivate button): suspend or reactivate one account.
export async function setUserStatus(
  admin: CurrentUser | null,
  userId: string,
  input: UpdateUserStatusInput,
): Promise<UserStatusDto> {
  const actor = assertAdmin(admin);
  const wanted = input.status;

  const result = await getAdminStore().transaction<UserStatusDto | (UserStatusDto & { from: UserStatusDto["status"] })>(async (tx) => {
    if (userId === actor.id) throw forbidden("You can't change your own status.");
    const user = await tx.findUser(userId);
    if (!user) throw new HttpError(404, "NOT_FOUND", "That user doesn't exist.");
    if (user.role === "ADMIN") throw forbidden("You can't change another admin's status.");
    if (user.status === wanted) return { id: user.id, status: user.status };
    if (!(await tx.setUserStatus(user.id, user.status, wanted))) throw concurrentUpdate();
    return { id: user.id, status: wanted, from: user.status };
  }, READ_COMMITTED);

  if ("from" in result) {
    // Accountability (OWASP A09): who changed whom, ids only. Logged after the commit.
    console.info("Admin changed user status", {
      adminId: actor.id,
      userId: result.id,
      from: result.from,
      to: result.status,
    });
    return { id: result.id, status: result.status };
  }
  return result;
}
