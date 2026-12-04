type Seat = "taken" | "you" | "open";

// The mockup's 3 x 6 board (docs/mockups/01-landing.png).
// prettier-ignore
const SEATS: readonly Seat[] = [
  "taken", "taken", "you", "taken", "open", "open",
  "taken", "taken", "open", "taken", "open", "open",
  "you", "taken", "taken", "open", "open", "open",
];

const SEAT_CLASSES: Record<Seat, string> = {
  taken: "bg-primary motion-safe:animate-seat-fill",
  you: "bg-sun motion-safe:animate-seat-fill",
  open: "border-[2.5px] border-dashed border-line",
};

// Decorative illustration of SeatDots, the app's signature element. The dots are hidden from
// screen readers; the caption says what they mean. No live numbers: the landing page is static,
// so it doesn't claim activity it can't show.
export function HeroSeatGrid() {
  return (
    <figure className="m-0 rounded-[28px] border-[1.5px] border-line bg-surface p-5 sm:p-8">
      <div aria-hidden="true" className="grid grid-cols-6 gap-2.5 sm:gap-3.5">
        {SEATS.map((seat, index) => (
          <span
            key={index}
            data-seat={seat}
            className={`aspect-square rounded-full ${SEAT_CLASSES[seat]}`}
            style={seat === "open" ? undefined : { animationDelay: `${index * 70}ms` }}
          />
        ))}
      </div>
      <figcaption className="mt-5 text-[15px] text-muted sm:mt-6">
        Every dot is a seat. Blue is taken, yellow is you.
      </figcaption>
    </figure>
  );
}
