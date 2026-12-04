import type { ModerationAction } from "@/lib/validation/admin";

// Browser helper for the moderation endpoint. Never throws: failures come back as { ok: false }.
export type ResolveResult =
  | { ok: true; status: string }
  | { ok: false; status: number; code: string };

function readField(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null && key in value
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

export async function resolveReportRequest(reportId: string, action: ModerationAction): Promise<ResolveResult> {
  try {
    const response = await fetch(`/api/v1/admin/reports/${encodeURIComponent(reportId)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const payload: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const code = readField(readField(payload, "error"), "code");
      return { ok: false, status: response.status, code: typeof code === "string" ? code : "UNKNOWN" };
    }
    const status = readField(readField(payload, "data"), "status");
    return typeof status === "string"
      ? { ok: true, status }
      : { ok: false, status: response.status, code: "UNKNOWN" };
  } catch {
    return { ok: false, status: 0, code: "NETWORK_ERROR" };
  }
}
