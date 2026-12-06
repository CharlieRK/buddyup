import { Suspense } from "react";
import { MyActivitiesContent } from "./MyActivitiesContent";

// The session read happens inside <Suspense> (Cache Components): the heading and the loading state
// render immediately, the lists stream in behind the boundary.
// Only searchParams is used, so the props are typed by hand instead of PageProps<...> (which also
// requires an unused `params`); Next still checks the default export against its own contract.
type MyActivitiesPageProps = { searchParams: Promise<{ tab?: string | string[] }> };

export default function MyActivitiesPage({ searchParams }: MyActivitiesPageProps) {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-10">
      <h1 className="mb-6 text-4xl font-extrabold text-ink">My activities</h1>
      <Suspense fallback={<p role="status">Loading your activities…</p>}>
        <MyActivitiesContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
