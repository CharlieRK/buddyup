import { notFound } from "next/navigation";
import { ManageRequestsList } from "@/components/requests/ManageRequestsList";
import { HttpError } from "@/lib/api/http-error";
import { requirePageUser } from "@/lib/auth/page-auth";
import { listRequestsForHost, type HostRequestsView } from "@/lib/services/join-requests";

type Props = { params: Promise<{ id: string }> };

export async function ManageRequestsContent({ params }: Props) {
  const { id } = await params;
  // Authoritative guard, before any data is read. A redirect error must propagate.
  const user = await requirePageUser(`/activities/${id}/requests`);

  let view: HostRequestsView | null = null;
  let forbidden = false;
  let missing = false;
  try {
    view = await listRequestsForHost(user, id);
  } catch (error) {
    if (error instanceof HttpError && error.status === 403) forbidden = true;
    else if (error instanceof HttpError && error.status === 404) missing = true;
    else {
      // Never show the underlying error (it can contain connection details); log only its name.
      console.error("Loading join requests failed", {
        errorName: error instanceof Error ? error.name : "NonError",
      });
    }
  }

  if (missing) notFound();
  if (forbidden) {
    return (
      <p role="alert" className="font-bold text-danger">
        Only the host can manage requests.
      </p>
    );
  }
  if (!view) {
    return (
      <p role="alert" className="font-bold text-danger">
        We couldn&apos;t load the requests. Try again.
      </p>
    );
  }

  return (
    <>
      <h1 className="mb-6 text-4xl font-extrabold text-ink">Requests for {view.activity.title}</h1>
      <ManageRequestsList
        activityId={view.activity.id}
        capacity={view.activity.capacity}
        spotsTaken={view.activity.spotsTaken}
        status={view.activity.status}
        requests={view.requests}
      />
    </>
  );
}
