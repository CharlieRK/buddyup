import { initials } from "@/lib/text/initials";

export type SeatDotsProps = {
  total: number;
  taken: number;
  /** The viewer holds the first taken seat (shown in the `sun` color). */
  mine?: boolean;
  /** "sm": 12px dots for cards. "lg": 50px avatars with initials for the detail page. */
  size?: "sm" | "lg";
  /** Names for the taken seats, in seat order (large variant only). */
  names?: string[];
};

type SeatState = "mine" | "taken" | "open";

const SMALL_CLASSES: Record<SeatState, string> = {
  mine: "bg-sun",
  taken: "bg-primary",
  open: "border-[1.5px] border-dashed border-line",
};

const LARGE_CLASSES: Record<SeatState, string> = {
  mine: "bg-sun text-sun-ink",
  taken: "bg-primary text-primary-ink",
  open: "border-[1.5px] border-dashed border-line text-muted",
};

// One dot per spot (AGENTS.md §5.3). The spoken summary is on the group; the dots are decoration.
export function SeatDots({ total, taken, mine = false, size = "sm", names = [] }: SeatDotsProps) {
  const seats = Array.from({ length: total }, (_, index): SeatState => {
    if (index >= taken) return "open";
    return mine && index === 0 ? "mine" : "taken";
  });
  const large = size === "lg";

  return (
    <span
      role="img"
      aria-label={`${taken} of ${total} spots taken`}
      className={`inline-flex flex-wrap items-center ${large ? "gap-3" : "gap-1.5"}`}
    >
      {seats.map((state, index) =>
        large ? (
          <span
            key={index}
            data-seat={state}
            className={`flex size-[50px] items-center justify-center rounded-full font-heading font-extrabold ${LARGE_CLASSES[state]}`}
          >
            {state === "open" ? "+" : initials(names[index] ?? "")}
          </span>
        ) : (
          <span key={index} data-seat={state} className={`size-3 rounded-full ${SMALL_CLASSES[state]}`} />
        ),
      )}
    </span>
  );
}
