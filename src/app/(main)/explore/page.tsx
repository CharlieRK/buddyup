import { Suspense } from "react";
import { ExploreContent } from "./ExploreContent";

// The heading is the static shell; the session, the filters and the feed stream in behind this
// page's own <Suspense> (Cache Components; the (main) layout's boundary only covers full loads).
export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:py-12">
      <h1 className="text-4xl font-extrabold text-ink sm:text-5xl">Explore</h1>
      <Suspense
        fallback={
          <p role="status" className="mt-8 text-muted">
            Loading activities…
          </p>
        }
      >
        <ExploreContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
