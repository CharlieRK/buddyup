import { errorResponse, ok } from "@/lib/api/responses";
import { requireUser } from "@/lib/auth/session";
import { getActivityDetail } from "@/lib/services/activities";
import { getViewerJoinState } from "@/lib/services/join-requests";

// The activity detail (US-06) with the viewer's state. The state comes from #10's join service,
// which re-reads everything; the host is known from the detail itself.
export async function GET(_request: Request, context: RouteContext<"/api/v1/activities/[id]">) {
  try {
    const user = await requireUser();
    const { id } = await context.params;

    const detail = await getActivityDetail(user.id, id);
    const viewer =
      detail.host.id === user.id
        ? { state: "host" as const }
        : await getViewerJoinState(user, id).then(({ viewerState, requestId }) => ({
            state: viewerState,
            ...(requestId ? { requestId } : {}),
          }));

    return ok({ ...detail, viewer });
  } catch (error) {
    return errorResponse(error);
  }
}
