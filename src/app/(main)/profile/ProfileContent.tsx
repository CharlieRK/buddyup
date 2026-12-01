import { LogoutButton } from "@/components/auth/LogoutButton";
import { ProfileEditor } from "@/components/profile/ProfileEditor";
import { requirePageUser } from "@/lib/auth/page-auth";
import { getMyProfile, type MyProfile } from "@/lib/services/users";

export async function ProfileContent() {
  // Authoritative guard, before any data is read. A redirect error must propagate.
  const user = await requirePageUser("/profile");

  let profile: MyProfile;
  try {
    profile = await getMyProfile(user);
  } catch (error) {
    // Never show the underlying error (it can contain connection details), and log only its name.
    console.error("Loading the profile failed", {
      errorName: error instanceof Error ? error.name : "NonError",
    });
    return (
      <p role="alert" className="font-bold text-danger">
        We couldn&apos;t load your profile. Try again.
      </p>
    );
  }

  return (
    <section
      aria-label="Your profile"
      className="flex w-full max-w-md flex-col gap-4 rounded-[20px] border-[1.5px] border-line bg-surface p-8"
    >
      <ProfileEditor initialProfile={profile} />
      <div className="flex justify-center">
        <LogoutButton />
      </div>
    </section>
  );
}
