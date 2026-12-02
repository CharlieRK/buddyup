import { CreateActivityForm } from "@/components/activities/CreateActivityForm";
import { requirePageUser } from "@/lib/auth/page-auth";

export default async function NewActivityPage() {
  // Authoritative check (the proxy is only optimistic); returns here after log in.
  await requirePageUser("/activities/new");

  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:py-12">
      <h1 className="text-4xl font-extrabold text-ink sm:text-5xl">Create activity</h1>
      <p className="mt-3 text-lg text-muted">Takes about a minute. You can edit it later.</p>
      <CreateActivityForm />
    </main>
  );
}
