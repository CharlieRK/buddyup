// "N spots left"; sun when exactly one is left, "Full" in muted at zero (AGENTS.md §5.3).
export function SpotsBadge({ spotsLeft }: { spotsLeft: number }) {
  if (spotsLeft <= 0) {
    return <span className="rounded-full px-3 py-1 text-sm font-bold text-muted">Full</span>;
  }
  const last = spotsLeft === 1;
  return (
    <span className={`rounded-full px-3 py-1 text-sm font-bold ${last ? "bg-sun text-sun-ink" : "text-ink"}`}>
      {spotsLeft} {last ? "spot" : "spots"} left
    </span>
  );
}
