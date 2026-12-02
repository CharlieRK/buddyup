import { useId } from "react";
import { SeatDots } from "@/components/activities/SeatDots";
import { CATEGORIES, type CategoryValue } from "@/lib/constants/categories";

export type ActivityPreviewCardProps = {
  category: CategoryValue;
  title: string;
  startTime: Date | null;
  location: string;
  capacity: number;
};

// The host counts as the first member (US-04 AC5), so one seat is taken from the start.
const HOST_SEATS = 1;

const TIME_FORMAT = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function ActivityPreviewCard({
  category,
  title,
  startTime,
  location,
  capacity,
}: ActivityPreviewCardProps) {
  const captionId = useId();
  const { label, color } = CATEGORIES[category];
  const spotsLeft = capacity - HOST_SEATS;
  const spotsText = `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left`;

  return (
    <section aria-labelledby={captionId}>
      <p id={captionId} className="mb-3 font-bold text-muted">
        Preview of your card
      </p>
      <div className="rounded-[20px] border-[1.5px] border-line bg-surface p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 font-bold text-ink">
            <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ backgroundColor: color }} />
            {label}
          </span>
          <span className="text-muted">{startTime ? TIME_FORMAT.format(startTime) : "Pick a date"}</span>
        </div>
        <p className="mt-4 text-2xl font-extrabold break-words text-ink font-heading">
          {title.trim() === "" ? "Your activity title" : title}
        </p>
        <p className="mt-3 break-words text-muted">{location.trim() === "" ? "Where you'll meet" : location}</p>
        <p className="mt-1 text-muted">Hosted by you</p>
        <div className="mt-6 flex items-center justify-between gap-3">
          <SeatDots total={capacity} taken={HOST_SEATS} mine />
          <span
            className={`rounded-full px-3 py-1 text-sm font-bold ${
              spotsLeft === 1 ? "bg-sun text-sun-ink" : "text-ink"
            }`}
          >
            {spotsText}
          </span>
        </div>
      </div>
    </section>
  );
}
