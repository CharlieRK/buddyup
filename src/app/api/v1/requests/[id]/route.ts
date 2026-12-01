import { HttpError } from "@/lib/api/http-error";
import { errorResponse, ok, rateLimited } from "@/lib/api/responses";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requireUser } from "@/lib/auth/session";
import {
  WITHDRAW_RATE_LIMIT,
  isJsonContentType,
  isValidResourceId,
} from "@/lib/services/join-request-policy";
import { changeRequestStatus } from "@/lib/services/join-requests";
import { updateJoinRequestSchema } from "@/lib/validation/join-requests";

// One route for every status change; the service decides who may do what (T7 adds the host's
// APPROVED / DECLINED there, not here).
export async function PATCH(request: Request, context: RouteContext<"/api/v1/requests/[id]">) {
  try {
    // Authentication first, before the body is read.
    const user = await requireUser();

    const rate = checkRateLimit(`withdraw:${user.id}`, WITHDRAW_RATE_LIMIT);
    if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);

    if (!isJsonContentType(request)) {
      throw new HttpError(400, "VALIDATION_ERROR", "Send the new status as JSON.");
    }
    const { id } = await context.params;
    if (!isValidResourceId(id)) throw new HttpError(404, "NOT_FOUND", "That request doesn't exist.");

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new HttpError(400, "VALIDATION_ERROR", "Send the new status as JSON.");
    }
    const input = updateJoinRequestSchema.parse(payload);

    return ok(await changeRequestStatus(user, id, input.status));
  } catch (error) {
    return errorResponse(error);
  }
}
