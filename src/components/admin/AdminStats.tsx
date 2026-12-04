import type { AdminStats as AdminStatsData } from "@/lib/services/admin-store";

const NUMBER = new Intl.NumberFormat("en-US");

export function AdminStats({ stats }: { stats: AdminStatsData }) {
  const items = [
    { label: "Students", value: stats.totalUsers },
    { label: "Activities this week", value: stats.activitiesThisWeek },
    { label: "Open reports", value: stats.openReports },
    { label: "Suspended users", value: stats.suspendedUsers },
  ];
  return (
    <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex flex-col-reverse rounded-[20px] border-[1.5px] border-line bg-surface p-5"
        >
          <dt className="text-muted">{item.label}</dt>
          <dd className="font-heading text-4xl font-extrabold text-ink">{NUMBER.format(item.value)}</dd>
        </div>
      ))}
    </dl>
  );
}
