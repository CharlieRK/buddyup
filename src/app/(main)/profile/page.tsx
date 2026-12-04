import { Suspense } from "react";
import { ProfileContent } from "./ProfileContent";

// The session read happens inside <Suspense> (Cache Components), like My activities.
// TODO(#7): the mockup's Hosting / Joined / Waiting stats and hosted list need the activities
// service; they are left out rather than shown with fake data.
export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-10">
      <h1 className="sr-only">Your profile</h1>
      <Suspense fallback={<p role="status">Loading your profile…</p>}>
        <ProfileContent />
      </Suspense>
    </main>
  );
}
