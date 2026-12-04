import { notFound, redirect } from "next/navigation";
import { ProfileCard } from "@/components/profile/ProfileCard";
import { ReportButton } from "@/components/reports/ReportButton";
import { HttpError } from "@/lib/api/http-error";
import { requirePageUser } from "@/lib/auth/page-auth";
import { getPublicProfile, type PublicProfile } from "@/lib/services/users";

type Props = { params: Promise<{ id: string }> };

// Public profile summary (US-03 AC3). The activity page links a host or member here as
// /users/<id>. Only the public fields are loaded, so there is no email to leak.
export async function PublicProfileContent({ params }: Props) {
  const { id } = await params;
  // Authoritative guard, before any data is read. A redirect error must propagate.
  const viewer = await requirePageUser(`/users/${encodeURIComponent(id)}`);
  if (viewer.id === id) redirect("/profile");

  let profile: PublicProfile;
  try {
    profile = await getPublicProfile(viewer, id);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) notFound();
    console.error("Loading a public profile failed", {
      errorName: error instanceof Error ? error.name : "NonError",
    });
    return (
      <p role="alert" className="font-bold text-danger">
        We couldn&apos;t load this profile. Try again.
      </p>
    );
  }

  return (
    <section
      aria-label="Student profile"
      className="flex w-full max-w-md flex-col gap-6 rounded-[20px] border-[1.5px] border-line bg-surface p-8"
    >
      <ProfileCard profile={profile} />
      <div className="flex justify-center">
        <ReportButton targetType="USER" targetId={profile.id} />
      </div>
    </section>
  );
}
