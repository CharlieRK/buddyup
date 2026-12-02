import Link from "next/link";
import { useId } from "react";
import { CATEGORIES, CATEGORY_VALUES, type CategoryValue } from "@/lib/constants/categories";
import type { FeedDate } from "@/lib/validation/activity-feed";

type Filters = { category?: CategoryValue; date: FeedDate };

const DATE_OPTIONS: { value: FeedDate; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "all", label: "All upcoming" },
];

// Filters are plain links, so they work without JavaScript and keep the URL shareable. A filter
// back at its default is dropped from the URL.
function filterHref({ category, date }: Filters): string {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (date !== "all") params.set("date", date);
  const query = params.toString();
  return query ? `/explore?${query}` : "/explore";
}

function FilterLink({ href, current, children }: { href: string; current: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] px-3 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        current ? "border-line bg-surface font-bold text-ink" : "border-transparent text-muted hover:text-ink"
      }`}
    >
      {children}
    </Link>
  );
}

// Mobile: each group is one row that scrolls sideways inside itself. Desktop: a sidebar column.
const ROW = "flex min-w-0 gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0";

export function ExploreFilters({ category, date }: Filters) {
  const categoryId = useId();
  const whenId = useId();

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <nav aria-labelledby={categoryId}>
        <h2 id={categoryId} className="mb-2 font-bold text-ink">
          Category
        </h2>
        <ul className={ROW}>
          <li>
            <FilterLink href={filterHref({ date })} current={!category}>
              <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-ink" />
              All
            </FilterLink>
          </li>
          {CATEGORY_VALUES.map((value) => (
            <li key={value}>
              <FilterLink href={filterHref({ category: value, date })} current={category === value}>
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-[3px]"
                  style={{ backgroundColor: CATEGORIES[value].color }}
                />
                {CATEGORIES[value].label}
              </FilterLink>
            </li>
          ))}
        </ul>
      </nav>
      <nav aria-labelledby={whenId}>
        <h2 id={whenId} className="mb-2 font-bold text-ink">
          When
        </h2>
        <ul className={ROW}>
          {DATE_OPTIONS.map((option) => (
            <li key={option.value}>
              <FilterLink href={filterHref({ category, date: option.value })} current={date === option.value}>
                {option.label}
              </FilterLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
