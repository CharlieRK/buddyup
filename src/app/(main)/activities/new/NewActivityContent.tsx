import { CreateActivityForm } from "@/components/activities/CreateActivityForm";
import { requirePageUser } from "@/lib/auth/page-auth";

// Reads the session at request time, so it must render inside the page's <Suspense>.
export async function NewActivityContent() {
  // Authoritative check (the proxy is only optimistic); returns here after log in.
  await requirePageUser("/activities/new");
  return <CreateActivityForm />;
}
