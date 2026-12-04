import { HttpError } from "@/lib/api/http-error";
import { getReportStore, type ReportReason, type ReportStatus, type ReportTargetType } from "@/lib/services/report-store";
import type { CreateReportInput } from "@/lib/validation/reports";

// What the reporter gets back. Never details, reporterId or resolvedById: those are admin-only.
export type ReportDto = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  status: ReportStatus;
  createdAt: string;
};

function alreadyReported(): HttpError {
  return new HttpError(409, "ALREADY_REPORTED", "You already reported this.");
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export async function createReport(user: { id: string }, input: CreateReportInput): Promise<ReportDto> {
  const store = getReportStore();

  const target = await store.findTarget(input.targetType, input.targetId);
  if (!target) throw new HttpError(404, "NOT_FOUND", "That doesn't exist.");
  if (target.ownerId === user.id) {
    throw new HttpError(403, "FORBIDDEN", "You can't report yourself or your own activity.");
  }
  if (await store.findReport(user.id, input.targetType, input.targetId)) throw alreadyReported();

  try {
    const report = await store.createReport({
      reporterId: user.id,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      details: input.details ?? null,
    });
    return {
      id: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      reason: report.reason,
      status: report.status,
      createdAt: report.createdAt.toISOString(),
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) throw alreadyReported();
    throw error;
  }
}
