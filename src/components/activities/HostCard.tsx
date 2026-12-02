import Link from "next/link";
import type { ActivityDetail } from "@/lib/services/activities";
import { initials } from "@/lib/text/initials";

function summary({ major, gradYear }: ActivityDetail["host"]): string | null {
  if (major && gradYear) return `${major}, class of ${gradYear}`;
  if (major) return major;
  if (gradYear) return `Class of ${gradYear}`;
  return null;
}

// The host's profile summary (US-06 AC1); the whole card links to their public profile (#6).
export function HostCard({ host }: { host: ActivityDetail["host"] }) {
  const line = summary(host);
  return (
    <Link
      href={`/users/${host.id}`}
      className="flex items-center gap-4 rounded-[20px] border-[1.5px] border-line bg-surface p-5 hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <span
        aria-hidden="true"
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-soft font-heading font-extrabold text-primary"
      >
        {initials(host.name)}
      </span>
      <span className="min-w-0">
        <span className="block font-bold break-words text-ink">{host.name}</span>
        {line ? <span className="block break-words text-muted">{line}</span> : null}
      </span>
    </Link>
  );
}
