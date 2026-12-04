import Link from "next/link";
import type { ReactNode } from "react";
import type { MyActivityItem } from "@/lib/services/join-request-store";

// TODO(#7): replace with the shared category labels/colors from lib/constants/categories.ts and
// the shared ActivityCard/SeatDots once Haoran's activities work lands.
const CATEGORY_LABELS: Record<string, string> = {
  SPORTS: "Sports",
  STUDY: "Study",
  FOOD: "Food",
  ARTS_CULTURE: "Arts & culture",
  OUTDOORS: "Outdoors",
  GAMING: "Gaming",
  OTHER: "Other",
};

function categoryLabel(category: string): string {
  const known = CATEGORY_LABELS[category];
  if (known) return known;
  const words = category.toLowerCase().replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// Campus time, so the same activity reads the same on the server and in every browser.
const START_TIME_FORMAT = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/New_York",
});

function spotsText(item: MyActivityItem["activity"]): string {
  if (item.status === "CANCELLED") return "Cancelled";
  if (item.status === "COMPLETED") return "Ended";
  const spotsLeft = Math.max(0, item.capacity - 1 - item.approvedCount);
  if (spotsLeft === 0) return "Full";
  return spotsLeft === 1 ? "1 spot left" : `${spotsLeft} spots left`;
}

type MyActivityCardProps = {
  item: MyActivityItem;
  flag: "Joined" | "Requested";
  action?: ReactNode;
};

export function MyActivityCard({ item, flag, action }: MyActivityCardProps) {
  const { activity } = item;
  return (
    <article className="flex flex-col gap-3 rounded-[20px] border-[1.5px] border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="font-bold text-ink">{categoryLabel(activity.category)}</span>
        <span className="rounded-full bg-primary-soft px-3 py-1 text-sm font-bold text-ink">{flag}</span>
      </div>
      <h3 className="text-xl font-extrabold text-ink">
        <Link
          href={`/activities/${activity.id}`}
          className="underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {activity.title}
        </Link>
      </h3>
      <p className="text-muted">{START_TIME_FORMAT.format(activity.startTime)}</p>
      <p className="text-muted">{activity.location}</p>
      <p className="text-muted">Hosted by {activity.hostName}</p>
      <p className="font-bold text-ink">{spotsText(activity)}</p>
      {action ? <div>{action}</div> : null}
    </article>
  );
}
