type SeatCounterProps = { capacity: number; spotsTaken: number };

// Feature-local seat counter for the Manage requests page (#11). The shared SeatDots (AGENTS.md
// §5.3) belongs to the activities work (#7-#9); when it lands, replace this component with it and
// keep the accessible label "N of M spots taken". The numbers always come from the server.
export function SeatCounter({ capacity, spotsTaken }: SeatCounterProps) {
  const taken = Math.min(Math.max(spotsTaken, 0), capacity);
  const left = capacity - taken;
  const label = `${spotsTaken} of ${capacity} spots taken`;
  const badge = left === 0 ? "Full" : left === 1 ? "1 spot left" : `${left} spots left`;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div role="img" aria-label={label} className="flex flex-wrap items-center gap-2">
        <span aria-hidden="true" className="flex flex-wrap gap-1">
          {Array.from({ length: capacity }, (_, index) => (
            <span
              key={index}
              className={`size-3 rounded-full ${index < taken ? "bg-primary" : "border-[1.5px] border-dashed border-line"}`}
            />
          ))}
        </span>
        <span className="font-bold text-ink">{label}</span>
      </div>
      <span
        className={`rounded-full px-3 py-1 text-sm font-bold ${left === 1 ? "bg-sun text-sun-ink" : "bg-surface-2 text-muted"}`}
      >
        {badge}
      </span>
    </div>
  );
}
