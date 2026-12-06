import Link from "next/link";
import { SeatDots } from "@/components/activities/SeatDots";
import { SpotsBadge } from "@/components/activities/SpotsBadge";
import { CATEGORIES } from "@/lib/constants/categories";
import type { FeedActivity } from "@/lib/services/activities";
import { formatStartTime } from "@/lib/time/campus-time";

const FLAG_LABELS: Record<NonNullable<FeedActivity["viewer"]>, string> = {
  HOSTING: "Hosting",
  JOINED: "Joined",
  REQUESTED: "Requested",
};

// The whole card is one link to the detail page (AGENTS.md §5.3). When the viewer hosts, joined or
// asked to join, the flag takes the time's place and the time moves next to the location.
export function ActivityCard({ activity, now }: { activity: FeedActivity; now: Date }) {
  const { label, color } = CATEGORIES[activity.category];
  const time = formatStartTime(activity.startTime, now);
  const flag = activity.viewer ? FLAG_LABELS[activity.viewer] : null;

  return (
    <Link
      href={`/activities/${activity.id}`}
      className="flex h-full flex-col rounded-[20px] border-[1.5px] border-line bg-surface p-5 hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 font-bold text-ink">
          <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ backgroundColor: color }} />
          {label}
        </span>
        {flag ? (
          <span className="rounded-full bg-ok-soft px-3 py-1 text-sm font-bold text-ok">{flag}</span>
        ) : (
          <span className="text-muted">{time}</span>
        )}
      </span>
      <h2 className="mt-4 text-2xl font-extrabold break-words text-ink font-heading">{activity.title}</h2>
      <span className="mt-3 break-words text-muted">{flag ? `${time}, ${activity.location}` : activity.location}</span>
      <span className="mt-1 text-muted">
        {activity.viewer === "HOSTING" ? "Hosted by you" : `Hosted by ${activity.hostName}`}
      </span>
      <span className="mt-auto flex items-center justify-between gap-3 pt-6">
        <SeatDots
          total={activity.capacity}
          taken={Math.min(activity.memberCount, activity.capacity)}
          mine={activity.viewer === "HOSTING"}
        />
        <SpotsBadge spotsLeft={activity.spotsLeft} />
      </span>
    </Link>
  );
}
