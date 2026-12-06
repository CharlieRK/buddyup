import { Suspense } from "react";
import { NewActivityContent } from "./NewActivityContent";

// The heading is the static shell; the session check and the form stream in behind this page's own
// <Suspense>. The (main) layout's boundary only covers full page loads, not client navigations
// between pages in the group (Cache Components, see #7).
export default function NewActivityPage() {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:py-12">
      <h1 className="text-4xl font-extrabold text-ink sm:text-5xl">Create activity</h1>
      <p className="mt-3 text-lg text-muted">Takes about a minute. You can edit it later.</p>
      <Suspense
        fallback={
          <p role="status" className="mt-8 text-muted">
            Loading the form…
          </p>
        }
      >
        <NewActivityContent />
      </Suspense>
    </main>
  );
}
