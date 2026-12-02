export type SeatDotsProps = {
  total: number;
  taken: number;
  /** The viewer holds the first taken seat (shown in the `sun` color). */
  mine?: boolean;
  /** TODO(#9): red-phase stub for the large detail-page variant. */
  size?: "sm" | "lg";
  names?: string[];
};

type SeatState = "mine" | "taken" | "open";

const SEAT_CLASSES: Record<SeatState, string> = {
  mine: "bg-sun",
  taken: "bg-primary",
  open: "border-[1.5px] border-dashed border-line",
};

// Small (12px) variant for cards. The large avatar variant arrives with the detail page (#9).
export function SeatDots({ total, taken, mine = false }: SeatDotsProps) {
  const seats = Array.from({ length: total }, (_, index): SeatState => {
    if (index >= taken) return "open";
    return mine && index === 0 ? "mine" : "taken";
  });

  return (
    <span
      role="img"
      aria-label={`${taken} of ${total} spots taken`}
      className="inline-flex flex-wrap items-center gap-1.5"
    >
      {seats.map((state, index) => (
        <span key={index} data-seat={state} className={`size-3 rounded-full ${SEAT_CLASSES[state]}`} />
      ))}
    </span>
  );
}
