"use client";

import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

// Placed in the navigation / profile by the pages that own those layouts.
export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await signOut({ redirect: false });
    } catch {
      // Still signed in: stay on the page and say so instead of pretending to log out.
      setError("Couldn't log you out. Try again.");
      setPending(false);
      return;
    }
    router.push("/");
    router.refresh();
    setPending(false);
  }

  return (
    <>
      <Button variant="secondary" loading={pending} onClick={onClick}>
        Log out
      </Button>
      {error ? (
        <p role="alert" className="mt-2 font-bold text-danger">
          {error}
        </p>
      ) : null}
    </>
  );
}
