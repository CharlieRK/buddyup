import { Suspense } from "react";
import { ManageRequestsContent } from "./ManageRequestsContent";

// The session and database reads happen inside <Suspense> (Cache Components); the shell and the
// loading state render immediately. Only the host passes the service's check (see the content).
export default function ManageRequestsPage({ params }: PageProps<"/activities/[id]/requests">) {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-10">
      <Suspense fallback={<p role="status">Loading requests…</p>}>
        <ManageRequestsContent params={params} />
      </Suspense>
    </main>
  );
}
