"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/TextAreaField";
import { sendReport } from "@/lib/reports/client";
import type { ReportReason, ReportTargetType } from "@/lib/services/report-store";
import { REPORT_DETAILS_MAX_LENGTH, REPORT_REASONS, REPORT_REASON_LABELS } from "@/lib/validation/reports";

type ReportButtonProps = {
  targetType: ReportTargetType;
  targetId: string;
  label?: string;
  onNotify?: (message: string) => void;
};

const GENERIC_ERROR = "Something went wrong. Try again.";

// Standalone: the page decides where to render it (and hides it for the host, since the API
// answers 403 for your own activity or profile). The API re-checks everything.
export function ReportButton({ targetType, targetId, label, onNotify }: ReportButtonProps) {
  const defaultLabel = targetType === "ACTIVITY" ? "Report this activity" : "Report this user";
  const triggerLabel = label ?? defaultLabel;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reported, setReported] = useState(false);

  useEffect(() => {
    if (open) dialogRef.current?.showModal();
  }, [open]);

  function openDialog() {
    setReason(null);
    setDetails("");
    setReasonError(null);
    setError(null);
    setNotice(null);
    setOpen(true);
  }

  function closeDialog() {
    dialogRef.current?.close();
    setOpen(false);
    triggerRef.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!reason) {
      setReasonError("Pick a reason.");
      return;
    }
    setReasonError(null);
    setError(null);
    setBusy(true);
    const result = await sendReport(targetType, targetId, reason, details.trim() === "" ? undefined : details.trim());
    setBusy(false);

    if (result.ok) {
      setReported(true);
      setNotice("Report sent");
      onNotify?.("Report sent");
      closeDialog();
      return;
    }
    switch (result.code) {
      case "ALREADY_REPORTED":
        setReported(true);
        setNotice("You already reported this.");
        closeDialog();
        return;
      case "RATE_LIMITED":
        setError("Too many reports. Try again later.");
        return;
      case "UNAUTHENTICATED":
        setError("Sign in to send a report.");
        return;
      default:
        setError(GENERIC_ERROR);
    }
  }

  return (
    <div>
      <button
        ref={triggerRef}
        type="button"
        onClick={openDialog}
        disabled={reported}
        className="min-h-11 font-bold text-muted underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60"
      >
        {reported ? "Reported" : triggerLabel}
      </button>
      {notice ? (
        <p role="status" className="font-bold text-ok">
          {notice}
        </p>
      ) : null}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) closeDialog();
        }}
        className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-[20px] border-[1.5px] border-line bg-surface p-6 text-ink backdrop:bg-ink/40"
      >
        {open ? (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <h2 id={titleId} className="font-heading text-xl font-extrabold">
              {defaultLabel}
            </h2>
            <fieldset className="flex flex-col gap-2" aria-describedby={reasonError ? `${titleId}-reason-error` : undefined}>
              <legend className="mb-1 font-bold">Reason</legend>
              {REPORT_REASONS.map((value) => (
                <label key={value} className="flex min-h-11 items-center gap-3">
                  <input
                    type="radio"
                    name="reason"
                    value={value}
                    checked={reason === value}
                    onChange={() => setReason(value)}
                    className="size-5 accent-primary"
                  />
                  {REPORT_REASON_LABELS[value]}
                </label>
              ))}
              {reasonError ? (
                <p id={`${titleId}-reason-error`} role="alert" className="text-sm font-bold text-danger">
                  {reasonError}
                </p>
              ) : null}
            </fieldset>
            <TextAreaField
              label="Details (optional)"
              name="details"
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              maxLength={REPORT_DETAILS_MAX_LENGTH}
            />
            {error ? (
              <p role="alert" className="font-bold text-danger">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={closeDialog} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Send report
              </Button>
            </div>
          </form>
        ) : null}
      </dialog>
    </div>
  );
}
