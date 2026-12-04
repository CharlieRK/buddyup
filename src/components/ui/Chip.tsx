export type ChipProps = {
  label: string;
  /** Category color, taken from `lib/constants/categories.ts`. */
  color: string;
  selected: boolean;
  onClick: () => void;
};

export function Chip({ label, color, selected, onClick }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] px-4 font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        selected ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:bg-surface-2"
      }`}
    >
      <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ backgroundColor: color }} />
      {label}
    </button>
  );
}
