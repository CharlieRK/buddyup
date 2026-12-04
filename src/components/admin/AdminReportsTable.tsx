"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { resolveReportRequest } from "@/lib/admin/client";
import type { AdminReportDto } from "@/lib/services/admin";
import type { ModerationAction } from "@/lib/validation/admin";

const TOAST_MS = 2500;

const REASON_LABELS: Record<AdminReportDto["reason"], string> = {
  SPAM: "Spam",
  HARASSMENT: "Harassment",
  UNSAFE: "Unsafe",
  OTHER: "Other",
};

const SUCCESS: Record<ModerationAction, string> = {
  DISMISS: "Report dismissed",
  REMOVE_ACTIVITY: "Activity removed",
  SUSPEND_USER: "User suspended",
};

// Fixed time zone so the server render and the browser agree (no hydration mismatch).
const DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "America/New_York",
});

function targetText(report: AdminReportDto): string {
  const kind = report.targetType === "ACTIVITY" ? "Activity" : "User";
  if (report.target.label === null) return `${kind} (removed)`;
  return report.targetType === "ACTIVITY" ? `Activity: “${report.target.label}”` : `User: ${report.target.label}`;
}

type Feedback = { kind: "notice" | "error"; text: string } | null;

// Cells stack as cards below md and become a table row from md up, so there is one set of
// buttons in the DOM (no duplicated controls for screen readers).
const CELL = "block px-5 py-1 md:table-cell md:py-4 md:align-middle";
const LABEL = "mr-2 text-sm font-bold text-muted md:hidden";

export function AdminReportsTable({ reports }: { reports: AdminReportDto[] }) {
  const [resolved, setResolved] = useState<ReadonlySet<string>>(new Set());
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ id: string; action: ModerationAction } | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  useEffect(() => {
    if (feedback?.kind !== "notice") return;
    const timer = setTimeout(() => setFeedback(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [feedback]);

  const visible = reports.filter((report) => !resolved.has(report.id));

  async function send(reportId: string, action: ModerationAction) {
    if (pendingId) return;
    setPendingId(reportId);
    setFeedback(null);
    const result = await resolveReportRequest(reportId, action);
    setPendingId(null);
    setConfirming(null);
    if (result.ok) {
      setResolved((prev) => new Set(prev).add(reportId));
      setFeedback({ kind: "notice", text: SUCCESS[action] });
    } else if (result.status === 409 && result.code === "INVALID_STATE") {
      setResolved((prev) => new Set(prev).add(reportId));
      setFeedback({ kind: "error", text: "Another admin already resolved this report." });
    } else {
      setFeedback({ kind: "error", text: "That didn't work. Try again." });
    }
  }

  return (
    <>
      {feedback?.kind === "error" ? (
        <p role="alert" className="mb-4 font-bold text-danger">
          {feedback.text}
        </p>
      ) : null}

      {visible.length === 0 ? (
        <p className="rounded-[20px] border-[1.5px] border-line bg-surface p-6 text-muted">
          No open reports. Nice and quiet.
        </p>
      ) : (
        <div className="rounded-[20px] border-[1.5px] border-line bg-surface">
          <table className="block w-full text-left md:table">
            <thead className="sr-only md:not-sr-only md:table-header-group">
              <tr className="md:border-b-[1.5px] md:border-line">
                {["Reason", "Reported", "Reported by", "Date", "Status", "Actions"].map((heading) => (
                  <th key={heading} scope="col" className="px-5 py-4 text-sm font-bold text-muted">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="block md:table-row-group">
              {visible.map((report) => {
                const busy = pendingId === report.id;
                const disabled = pendingId !== null;
                const isConfirming = confirming?.id === report.id;
                const destructive: ModerationAction =
                  report.targetType === "ACTIVITY" ? "REMOVE_ACTIVITY" : "SUSPEND_USER";
                return (
                  <tr
                    key={report.id}
                    className="block border-b-[1.5px] border-line py-3 last:border-b-0 md:table-row md:py-0"
                  >
                    <td className={`${CELL} font-bold text-ink`}>
                      <span className={LABEL}>Reason</span>
                      {REASON_LABELS[report.reason]}
                    </td>
                    <td className={`${CELL} text-ink`}>
                      <span className={LABEL}>Reported</span>
                      <span>{targetText(report)}</span>
                      {report.details ? (
                        <span className="mt-1 block text-sm break-words text-muted">{report.details}</span>
                      ) : null}
                    </td>
                    <td className={`${CELL} text-ink`}>
                      <span className={LABEL}>Reported by</span>
                      <span>{report.reporter.name}</span>
                    </td>
                    <td className={`${CELL} text-ink`}>
                      <span className={LABEL}>Date</span>
                      <time dateTime={report.createdAt}>{DATE.format(new Date(report.createdAt))}</time>
                    </td>
                    <td className={CELL}>
                      <span className={LABEL}>Status</span>
                      <span className="rounded-full bg-sun px-3 py-1 text-sm font-bold text-sun-ink">Open</span>
                    </td>
                    <td className={`${CELL} pt-3`}>
                      {isConfirming ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm text-ink">
                            {destructive === "REMOVE_ACTIVITY" ? "Remove this activity?" : "Suspend this user?"}
                          </span>
                          <Button
                            variant="danger"
                            autoFocus
                            loading={busy}
                            disabled={disabled}
                            onClick={() => void send(report.id, destructive)}
                          >
                            {destructive === "REMOVE_ACTIVITY" ? "Confirm remove" : "Confirm suspend"}
                          </Button>
                          <Button variant="secondary" disabled={disabled} onClick={() => setConfirming(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="secondary"
                            loading={busy}
                            disabled={disabled}
                            onClick={() => void send(report.id, "DISMISS")}
                          >
                            Dismiss
                          </Button>
                          <Button
                            variant="danger-soft"
                            disabled={disabled}
                            onClick={() => setConfirming({ id: report.id, action: destructive })}
                          >
                            {destructive === "REMOVE_ACTIVITY" ? "Remove activity" : "Suspend user"}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {feedback?.kind === "notice" ? (
        <p
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-ink px-5 py-3 font-bold text-bg"
        >
          {feedback.text}
        </p>
      ) : null}
    </>
  );
}
