import type { ReportReason, ReportTargetType } from "@/lib/services/report-store";

// Browser helper for POST /api/v1/reports. It never throws: failures come back as { ok: false }.
export type ReportResult = { ok: true } | { ok: false; status: number; code: string };

export async function sendReport(
  targetType: ReportTargetType,
  targetId: string,
  reason: ReportReason,
  details?: string,
): Promise<ReportResult> {
  const trimmed = details?.trim() ?? "";
  try {
    const response = await fetch("/api/v1/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType, targetId, reason, ...(trimmed === "" ? {} : { details: trimmed }) }),
    });
    if (response.ok) return { ok: true };
    const payload: unknown = await response.json().catch(() => null);
    const code =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof payload.error === "object" &&
      payload.error !== null &&
      "code" in payload.error &&
      typeof payload.error.code === "string"
        ? payload.error.code
        : "UNKNOWN";
    return { ok: false, status: response.status, code };
  } catch {
    return { ok: false, status: 0, code: "NETWORK_ERROR" };
  }
}
