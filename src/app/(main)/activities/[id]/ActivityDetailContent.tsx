import Link from "next/link";
import { notFound } from "next/navigation";
import { useId } from "react";
import { HostCard } from "@/components/activities/HostCard";
import { JoinRequestButton } from "@/components/activities/JoinRequestButton";
import { SeatDots } from "@/components/activities/SeatDots";
import { SpotsBadge } from "@/components/activities/SpotsBadge";
import { ReportButton } from "@/components/reports/ReportButton";
import { HttpError } from "@/lib/api/http-error";
import { requirePageUser } from "@/lib/auth/page-auth";
import { CATEGORIES } from "@/lib/constants/categories";
import { getActivityDetail, type ActivityDetail } from "@/lib/services/activities";
import { getViewerJoinState } from "@/lib/services/join-requests";
import { formatStartTime } from "@/lib/time/campus-time";

type Props = { params: Promise<{ id: string }> };

async function loadDetail(viewerId: string, id: string): Promise<ActivityDetail> {
  try {
    return await getActivityDetail(viewerId, id);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  }
}

function MetaIcon({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 shrink-0 fill-none stroke-current stroke-2 text-muted"
    >
      <path d={path} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ICONS = {
  time: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  place: "M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  people:
    "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM21 19v-1a4 4 0 0 0-3-3.9M15.5 4.6a3 3 0 0 1 0 5.8",
};

// Reads the session and the activity at request time, so it renders inside the page's <Suspense>.
export async function ActivityDetailContent({ params }: Props) {
  const { id } = await params;
  const user = await requirePageUser(`/activities/${id}`);
  const activity = await loadDetail(user.id, id);
  const isHost = activity.host.id === user.id;
  // The host's view needs no join state; everyone else's comes from #10's service.
  const join = isHost ? null : await getViewerJoinState(user, id);

  return <DetailView activity={activity} join={join} />;
}

function DetailView({
  activity,
  join,
}: {
  activity: ActivityDetail;
  join: Awaited<ReturnType<typeof getViewerJoinState>> | null;
}) {
  const goingId = useId();
  const hostId = useId();
  const { label, color } = CATEGORIES[activity.category];
  const firstNames = activity.members.map((member) => member.name.trim().split(/\s+/)[0]).join(", ");
  const viewerState = join && join.viewerState !== "host" ? join.viewerState : null;

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">
        <p className="inline-flex items-center gap-2 font-bold text-ink">
          <span aria-hidden="true" className="size-3 rounded-[3px]" style={{ backgroundColor: color }} />
          {label}
        </p>
        <h1 className="mt-2 text-4xl font-extrabold break-words text-ink sm:text-5xl">{activity.title}</h1>
        {activity.status === "CANCELLED" ? (
          <p className="mt-4 rounded-xl bg-danger-soft px-4 py-3 font-bold text-danger">This activity was cancelled.</p>
        ) : null}
        <ul className="mt-5 flex flex-wrap gap-x-8 gap-y-3 text-ink">
          <li className="inline-flex items-center gap-2">
            <MetaIcon path={ICONS.time} />
            <span>{formatStartTime(activity.startTime, new Date())}</span>
          </li>
          <li className="inline-flex min-w-0 items-center gap-2">
            <MetaIcon path={ICONS.place} />
            <span className="break-words">{activity.location}</span>
          </li>
          <li className="inline-flex items-center gap-2">
            <MetaIcon path={ICONS.people} />
            <span>Up to {activity.capacity} people</span>
          </li>
        </ul>
        {activity.description ? (
          <p className="mt-6 text-lg break-words whitespace-pre-line text-ink">{activity.description}</p>
        ) : null}
      </div>

      <section
        aria-labelledby={goingId}
        className="rounded-[20px] border-[1.5px] border-line bg-surface p-6 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id={goingId} className="text-2xl font-extrabold text-ink">
            Who&apos;s going
          </h2>
          <SpotsBadge spotsLeft={activity.spotsLeft} />
        </div>
        <div className="mt-5">
          <SeatDots
            size="lg"
            total={activity.capacity}
            taken={Math.min(activity.memberCount, activity.capacity)}
            names={activity.members.map((member) => member.name)}
          />
        </div>
        <p className="mt-4 break-words text-muted">{firstNames}</p>
        <div className="mt-6">
          {viewerState === null ? (
            <Link
              href={`/activities/${activity.id}/requests`}
              className="flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-5 font-bold text-primary-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Manage requests ({activity.pendingCount ?? 0})
            </Link>
          ) : (
            <JoinRequestButton
              activityId={activity.id}
              hostName={activity.host.name}
              viewerState={viewerState}
              requestId={join?.requestId}
            />
          )}
        </div>
      </section>

      <div className="min-w-0 lg:col-start-1 lg:row-start-2">
        <section aria-labelledby={hostId}>
          <h2 id={hostId} className="text-2xl font-extrabold text-ink">
            Host
          </h2>
          <div className="mt-4 max-w-xl">
            <HostCard host={activity.host} />
          </div>
        </section>
        {viewerState !== null ? (
          <div className="mt-8">
            <ReportButton targetType="ACTIVITY" targetId={activity.id} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
