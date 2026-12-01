import Link from "next/link";
import { MyActivityCard } from "@/components/requests/MyActivityCard";
import { WithdrawRequestButton } from "@/components/requests/WithdrawRequestButton";
import { requirePageUser } from "@/lib/auth/page-auth";
import { listMyRequests } from "@/lib/services/join-requests";
import type { MyActivityItem } from "@/lib/services/join-request-store";

// TODO(#7): the Hosting tab needs Haoran's activities service (activities hosted by the user).
// Until it exists the tab stays visible but says so, instead of showing fake data or an empty list
// that looks like "you host nothing". Flip this when the service lands and render its list.
const HOSTING_AVAILABLE = false;

type Tab = "hosting" | "joined" | "requested";

function parseTab(value: string | string[] | undefined): Tab {
  const first = Array.isArray(value) ? value[0] : value;
  return first === "hosting" || first === "requested" ? first : "joined";
}

type Props = { searchParams: Promise<{ tab?: string | string[] }> };

export async function MyActivitiesContent({ searchParams }: Props) {
  const tab = parseTab((await searchParams).tab);
  // Authoritative guard, before any data is read. A redirect error must propagate.
  const user = await requirePageUser("/me/activities");

  let lists: { joined: MyActivityItem[]; requested: MyActivityItem[] };
  try {
    lists = await listMyRequests(user);
  } catch (error) {
    // Never show the underlying error (it can contain connection details), and log only its name.
    console.error("Loading My activities failed", {
      errorName: error instanceof Error ? error.name : "NonError",
    });
    return (
      <p role="alert" className="font-bold text-danger">
        We couldn&apos;t load your activities. Try again.
      </p>
    );
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "hosting", label: "Hosting" },
    { key: "joined", label: `Joined (${lists.joined.length})` },
    { key: "requested", label: `Requested (${lists.requested.length})` },
  ];

  return (
    <>
      <nav aria-label="My activities views">
        <ul className="flex flex-wrap gap-2 rounded-2xl bg-surface-2 p-1.5">
          {tabs.map(({ key, label }) => (
            <li key={key}>
              <Link
                href={`/me/activities?tab=${key}`}
                aria-current={tab === key ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-xl px-4 font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${tab === key ? "bg-surface text-ink" : "text-muted"}`}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-6 flex flex-col gap-4">
        {tab === "hosting" ? (
          HOSTING_AVAILABLE ? null : (
            <p className="text-muted">
              Hosting isn&apos;t available yet. Your hosted activities will appear here once activities
              are connected.
            </p>
          )
        ) : null}

        {tab === "joined" ? <ActivityList items={lists.joined} flag="Joined" /> : null}
        {tab === "requested" ? <ActivityList items={lists.requested} flag="Requested" /> : null}
      </div>
    </>
  );
}

function ActivityList({ items, flag }: { items: MyActivityItem[]; flag: "Joined" | "Requested" }) {
  if (items.length === 0) {
    return <p className="text-muted">Nothing here yet. Start one and others can join you.</p>;
  }
  return (
    <>
      {items.map((item) => (
        <MyActivityCard
          key={item.request.id}
          item={item}
          flag={flag}
          action={
            flag === "Requested" ? (
              <WithdrawRequestButton requestId={item.request.id} activityTitle={item.activity.title} />
            ) : undefined
          }
        />
      ))}
    </>
  );
}
