import { HttpError } from "@/lib/api/http-error";
import { created, errorResponse } from "@/lib/api/responses";
import { requireUser } from "@/lib/auth/session";
import { requestToJoin } from "@/lib/services/join-requests";
import { createJoinRequestSchema } from "@/lib/validation/join-requests";

export async function POST(request: Request, context: RouteContext<"/api/v1/activities/[id]/requests">) {
  try {
    // Authentication first, before the body is read.
    const user = await requireUser();

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new HttpError(400, "VALIDATION_ERROR", "Send the request details as JSON.");
    }
    const input = createJoinRequestSchema.parse(payload);

    const { id } = await context.params;
    return created(await requestToJoin(user, id, input));
  } catch (error) {
    return errorResponse(error);
  }
}
