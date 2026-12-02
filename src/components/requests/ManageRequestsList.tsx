"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SeatCounter } from "@/components/requests/SeatCounter";
import { Button } from "@/components/ui/Button";
import { decideJoinRequest } from "@/lib/requests/client";

export type HostRequest = {
  id: string;
  message: string | null;
  createdAt: string;
  requester: { id: string; name: string; major: string | null; gradYear: number | null; interests: string[] };
};

type ManageRequestsListProps = {
  activityId: string;
  capacity: number;
  spotsTaken: number;
  status: string;
  requests: HostRequest[];
};

// What the last server answer told us. It is dropped as soon as the server-rendered props change
// (router.refresh() delivers them), so a stale answer can never outlive fresh data.
type ServerView = { spotsTaken: number; status: string; full: boolean };

type Feedback = { kind: "notice" | "error"; text: string } | null;

const TOAST_MS = 2500;

export function ManageRequestsList({ capacity, spotsTaken, status, requests }: ManageRequestsListProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [decided, setDecided] = useState<ReadonlySet<string>>(new Set());
  const [view, setView] = useState<ServerView | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [seen, setSeen] = useState({ spotsTaken, status });

  // Reset the server answer when new props arrive (adjusting state during render, per React docs).
  if (seen.spotsTaken !== spotsTaken || seen.status !== status) {
    setSeen({ spotsTaken, status });
    setView(null);
  }

  useEffect(() => {
    if (feedback?.kind !== "notice") return;
    const timer = setTimeout(() => setFeedback(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [feedback]);

  const shownSpots = view?.spotsTaken ?? spotsTaken;
  const shownStatus = view?.status ?? status;
  const isFull = view?.full === true || shownStatus === "FULL" || shownSpots >= capacity;
  const pending = requests.filter((request) => !decided.has(request.id));

  async function decide(requestId: string, next: "APPROVED" | "DECLINED") {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    const result = await decideJoinRequest(requestId, next);
    setBusy(false);

    if (result.ok) {
      setDecided((previous) => new Set(previous).add(requestId));
      setView({
        spotsTaken: result.activity.spotsTaken,
        status: result.activity.status,
        full: result.activity.status === "FULL",
      });
      setFeedback({ kind: "notice", text: next === "APPROVED" ? "Request approved" : "Request declined" });
      router.refresh();
      return;
    }
    if (result.code === "ACTIVITY_FULL") {
      // Keep the counter as is; the refresh below brings the real numbers.
      setView({ spotsTaken: shownSpots, status: shownStatus, full: true });
      setFeedback({ kind: "error", text: "This activity is full." });
      router.refresh();
      return;
    }
    if (result.code === "RATE_LIMITED") {
      // Refused before any work was done, so nothing to refresh; ask the host to slow down.
      setFeedback({ kind: "error", text: "Too many requests. Wait a moment and try again." });
      return;
    }
    if (result.code === "INVALID_STATE") {
      setFeedback({ kind: "error", text: "This request was already handled." });
      router.refresh();
      return;
    }
    // The server may have committed even though the answer was lost or malformed: refresh so the
    // list never stays stale (a retry is safe, it answers 409 INVALID_STATE).
    setFeedback({ kind: "error", text: "Something went wrong. Try again." });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <SeatCounter capacity={capacity} spotsTaken={shownSpots} />

      {feedback?.kind === "notice" ? (
        <p role="status" className="font-bold text-ok">
          {feedback.text}
        </p>
      ) : null}
      {feedback?.kind === "error" ? (
        <p role="alert" className="font-bold text-danger">
          {feedback.text}
        </p>
      ) : null}

      {pending.length === 0 ? (
        <p className="text-muted">No pending requests.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {pending.map((request) => {
            const { requester } = request;
            const summary = [
              requester.major,
              requester.gradYear === null ? null : `Class of ${requester.gradYear}`,
            ].filter((part): part is string => part !== null);
            return (
              <li
                key={request.id}
                className="flex flex-col gap-3 rounded-[20px] border-[1.5px] border-line bg-surface p-5"
              >
                <div>
                  <h2 className="text-xl font-extrabold text-ink">{requester.name}</h2>
                  {summary.length > 0 ? <p className="text-muted">{summary.join(" · ")}</p> : null}
                  {requester.interests.length > 0 ? (
                    <p className="text-muted">Interests: {requester.interests.join(", ")}</p>
                  ) : null}
                </div>
                {request.message ? <p className="text-ink">{request.message}</p> : null}
                <div className="flex flex-wrap gap-3">
                  <Button
                    loading={busy}
                    disabled={isFull}
                    onClick={() => decide(request.id, "APPROVED")}
                    aria-label={`Approve ${requester.name}`}
                  >
                    {isFull ? "Full" : "Approve"}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => decide(request.id, "DECLINED")}
                    aria-label={`Decline ${requester.name}`}
                  >
                    Decline
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
