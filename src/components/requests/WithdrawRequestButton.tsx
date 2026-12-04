"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { withdrawJoinRequest } from "@/lib/requests/client";

type WithdrawRequestButtonProps = {
  requestId: string;
  activityTitle: string;
  onNotify?: (message: string) => void;
};

// Same API call as the detail page button; the server decides whether the withdrawal is allowed.
export function WithdrawRequestButton({ requestId, activityTitle, onNotify }: WithdrawRequestButtonProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function onClick() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const result = await withdrawJoinRequest(requestId);
    setBusy(false);

    if (result.ok) {
      if (onNotify) onNotify("Request withdrawn");
      else setNotice("Request withdrawn");
      router.refresh();
      return;
    }
    if (result.code === "INVALID_STATE") {
      setError("This request can't be withdrawn anymore.");
      router.refresh();
      return;
    }
    setError("Something went wrong. Try again.");
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="secondary"
        loading={busy}
        onClick={onClick}
        aria-label={`Withdraw request for ${activityTitle}`}
      >
        Withdraw request
      </Button>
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
