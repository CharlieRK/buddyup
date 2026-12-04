import Link from "next/link";
import { AdminReportsTable } from "@/components/admin/AdminReportsTable";
import { AdminStats } from "@/components/admin/AdminStats";
import { requirePageUser } from "@/lib/auth/page-auth";
import { getAdminStats, listOpenReports, type AdminReportDto, type AdminStats as Stats } from "@/lib/services/admin";

// Authoritative guard for /admin: requirePageUser re-reads the user from the database (signed out
// or suspended -> /login), then the role check runs BEFORE any admin data is loaded. The services
// check the role again (assertAdmin), so a mistake here still cannot leak data.
export async function AdminDashboardContent() {
  const user = await requirePageUser("/admin");

  if (user.role !== "ADMIN") {
    return (
      <section aria-labelledby="forbidden-heading" className="py-10">
        <p className="text-sm font-bold text-muted">Error 403</p>
        <h1 id="forbidden-heading" className="mt-2 text-4xl font-extrabold text-ink">
          You don&apos;t have access to this page
        </h1>
        <p className="mt-3 text-muted">The moderation dashboard is only for BuddyUp admins.</p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-bold text-primary-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Back to app
        </Link>
      </section>
    );
  }

  let data: { reports: AdminReportDto[]; stats: Stats } | null = null;
  try {
    const [reports, stats] = await Promise.all([listOpenReports(user), getAdminStats(user)]);
    data = { reports, stats };
  } catch (error) {
    // Never render or log the message (it can carry connection details); log only its name.
    console.error("Loading moderation data failed", {
      errorName: error instanceof Error ? error.name : "NonError",
    });
  }

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-extrabold text-ink">Moderation</h1>
          <p className="mt-2 text-muted">Review reports and keep BuddyUp safe.</p>
        </div>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-xl bg-surface-2 px-5 font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Back to app
        </Link>
      </div>
      {data ? (
        <>
          <AdminStats stats={data.stats} />
          <h2 className="mt-10 mb-4 text-2xl font-extrabold text-ink">Reports</h2>
          <AdminReportsTable reports={data.reports} />
        </>
      ) : (
        <p role="alert" className="font-bold text-danger">
          We couldn&apos;t load the moderation data. Try again.
        </p>
      )}
    </>
  );
}
