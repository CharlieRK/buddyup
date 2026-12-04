import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminDashboardContent } from "./AdminDashboardContent";

export const metadata: Metadata = { title: "Moderation · BuddyUp" };

// The session, role check and database reads happen inside <Suspense> (Cache Components).
export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-10">
      <Suspense fallback={<p role="status">Loading moderation…</p>}>
        <AdminDashboardContent />
      </Suspense>
    </main>
  );
}
