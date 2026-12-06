import Link from "next/link";
import { Suspense } from "react";
import { ActivityDetailContent } from "./ActivityDetailContent";

// The back link is the static shell; the session and the activity stream in behind this page's
// own <Suspense> (Cache Components). The activity's title is the h1, once it has loaded.
export default function ActivityDetailPage({ params }: PageProps<"/activities/[id]">) {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:py-12">
      <Link
        href="/explore"
        className="inline-flex min-h-11 items-center gap-2 font-bold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span aria-hidden="true">‹</span>
        Back to Explore
      </Link>
      <Suspense
        fallback={
          <p role="status" className="mt-8 text-muted">
            Loading activity…
          </p>
        }
      >
        <ActivityDetailContent params={params} />
      </Suspense>
    </main>
  );
}
