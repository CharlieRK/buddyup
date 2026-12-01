import { HttpError } from "@/lib/api/http-error";
import { errorResponse, ok } from "@/lib/api/responses";
import { requireUser } from "@/lib/auth/session";
import { changeRequestStatus } from "@/lib/services/join-requests";
import { updateJoinRequestSchema } from "@/lib/validation/join-requests";

// One route for every status change; the service decides who may do what (T7 adds the host's
// APPROVED / DECLINED there, not here).
export async function PATCH(request: Request, context: RouteContext<"/api/v1/requests/[id]">) {
  try {
    // Authentication first, before the body is read.
    const user = await requireUser();

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new HttpError(400, "VALIDATION_ERROR", "Send the new status as JSON.");
    }
    const input = updateJoinRequestSchema.parse(payload);

    const { id } = await context.params;
    return ok(await changeRequestStatus(user, id, input.status));
  } catch (error) {
    return errorResponse(error);
  }
}
