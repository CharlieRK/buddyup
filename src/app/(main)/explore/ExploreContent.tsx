import Link from "next/link";
import { ActivityCard } from "@/components/activities/ActivityCard";
import { ExploreFilters } from "@/components/activities/ExploreFilters";
import { requirePageUser } from "@/lib/auth/page-auth";
import { listUpcomingActivities } from "@/lib/services/activities";
import { parseFeedQuery, type FeedQuery } from "@/lib/validation/activity-feed";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Reads the session, the URL filters and the database at request time, so it renders inside the
// page's <Suspense>. Server Components may call services directly for reads (AGENTS.md §2.2).
export async function ExploreContent({ searchParams }: Props) {
  // Authoritative check (the proxy is only optimistic); the proxy keeps the filters in callbackUrl.
  const user = await requirePageUser("/explore");

  // A hand-edited URL with an unknown filter shows everything instead of an error page.
  const parsed = parseFeedQuery(await searchParams);
  const query: FeedQuery = parsed.success ? parsed.data : { date: "all" };
  const activities = await listUpcomingActivities({ viewerId: user.id, ...query });
  const now = new Date();

  return (
    <>
      <p className="mt-3 text-lg text-muted">
        {activities.length} {activities.length === 1 ? "activity" : "activities"} coming up
      </p>
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="min-w-0">
          <ExploreFilters category={query.category} date={query.date} />
        </aside>
        {activities.length === 0 ? (
          <div className="rounded-[20px] border-[1.5px] border-line bg-surface p-8 text-center">
            <p className="text-lg text-ink">Nothing here yet. Start one and others can join you.</p>
            <Link
              href="/activities/new"
              className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-bold text-primary-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Create activity
            </Link>
          </div>
        ) : (
          <ul aria-label="Activities" className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
            {activities.map((activity) => (
              <li key={activity.id} className="min-w-0">
                <ActivityCard activity={activity} now={now} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
