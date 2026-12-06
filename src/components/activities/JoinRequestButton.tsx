"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/TextAreaField";
import { sendJoinRequest, withdrawJoinRequest } from "@/lib/requests/client";
import { JOIN_MESSAGE_MAX_LENGTH } from "@/lib/validation/join-requests";

type ViewState = "can-request" | "pending" | "approved" | "declined" | "full" | "closed";

type JoinRequestButtonProps = {
  activityId: string;
  hostName: string;
  viewerState: ViewState;
  requestId?: string;
  onNotify?: (message: string) => void;
};

const GENERIC_ERROR = "Something went wrong. Try again.";

// The viewer state is decided on the server (getViewerJoinState) and passed in; this component
// only reflects it and calls the API, which re-checks everything.
export function JoinRequestButton({
  activityId,
  hostName,
  viewerState,
  requestId,
  onNotify,
}: JoinRequestButtonProps) {
  const router = useRouter();
  const [view, setView] = useState<ViewState>(viewerState);
  const [currentRequestId, setCurrentRequestId] = useState<string | undefined>(requestId);
  const [formOpen, setFormOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function notify(text: string) {
    if (onNotify) onNotify(text);
    else setNotice(text);
  }

  async function onSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const result = await sendJoinRequest(activityId, message.trim() === "" ? undefined : message.trim());
    setBusy(false);

    if (result.ok) {
      setCurrentRequestId(result.request.id);
      setView("pending");
      setFormOpen(false);
      setMessage("");
      notify("Request sent");
      return;
    }
    switch (result.code) {
      case "DUPLICATE_REQUEST":
        setError("You already asked to join this activity.");
        router.refresh();
        break;
      case "ACTIVITY_FULL":
        setError("This activity is full.");
        setView("full");
        break;
      case "INVALID_STATE":
        setError("This activity is closed.");
        setView("closed");
        break;
      case "PENDING_LIMIT":
        setError("You have 20 pending requests. Withdraw one before asking to join another.");
        break;
      case "RATE_LIMITED":
        setError("You're sending requests too fast. Wait a moment and try again.");
        break;
      case "CONCURRENT_UPDATE":
        setError("Too many people are joining at once. Try again.");
        break;
      case "FORBIDDEN":
        setError("You can't request to join your own activity.");
        break;
      case "UNAUTHENTICATED":
        setError("Log in to request to join.");
        break;
      default:
        setError(GENERIC_ERROR);
    }
  }

  async function onWithdraw() {
    if (busy || !currentRequestId) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const result = await withdrawJoinRequest(currentRequestId);
    setBusy(false);

    if (result.ok) {
      setCurrentRequestId(undefined);
      setView("can-request");
      setFormOpen(false);
      notify("Request withdrawn");
      return;
    }
    if (result.code === "INVALID_STATE") {
      setError("This request can't be withdrawn anymore.");
      router.refresh();
      return;
    }
    setError(GENERIC_ERROR);
  }

  return (
    <div className="flex flex-col gap-3">
      {view === "can-request" && !formOpen ? (
        <Button className="w-full" onClick={() => setFormOpen(true)}>
          Request to join
        </Button>
      ) : null}

      {view === "can-request" && formOpen ? (
        <form onSubmit={onSend} className="flex flex-col gap-3">
          <TextAreaField
            label={`Message to ${hostName} (optional)`}
            name="message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={JOIN_MESSAGE_MAX_LENGTH}
            disabled={busy}
          />
          <div className="flex gap-3">
            <Button type="submit" loading={busy} className="flex-1">
              Send request
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {view === "pending" ? (
        <>
          <p className="font-bold text-ink">Waiting for {hostName}</p>
          <Button variant="secondary" loading={busy} onClick={onWithdraw} className="w-full">
            Withdraw request
          </Button>
        </>
      ) : null}

      {view === "approved" ? <p className="font-bold text-ok">You&apos;re in</p> : null}

      {view === "declined" ? (
        <Button disabled className="w-full">
          Request declined
        </Button>
      ) : null}
      {view === "full" ? (
        <Button disabled className="w-full">
          Full
        </Button>
      ) : null}
      {view === "closed" ? (
        <Button disabled className="w-full">
          Closed
        </Button>
      ) : null}

      {error ? (
        <p role="alert" className="font-bold text-danger">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="font-bold text-ok">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
