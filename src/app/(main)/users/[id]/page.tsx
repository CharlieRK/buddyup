import { Suspense } from "react";
import { PublicProfileContent } from "./PublicProfileContent";

export default function PublicProfilePage({ params }: PageProps<"/users/[id]">) {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-10">
      <h1 className="sr-only">Student profile</h1>
      <Suspense fallback={<p role="status">Loading this profile…</p>}>
        <PublicProfileContent params={params} />
      </Suspense>
    </main>
  );
}
