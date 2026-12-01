import { HttpError } from "@/lib/api/http-error";
import { errorResponse, ok, rateLimited } from "@/lib/api/responses";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requireAdmin } from "@/lib/auth/session";
import { setUserStatus } from "@/lib/services/admin";
import { ADMIN_RATE_LIMIT } from "@/lib/services/admin-policy";
import { isJsonContentType, isValidResourceId } from "@/lib/services/join-request-policy";
import { updateUserStatusSchema } from "@/lib/validation/admin";

// Suspend or reactivate an account. Reactivation is API-only (no dashboard button).
export async function PATCH(request: Request, { params }: RouteContext<"/api/v1/admin/users/[id]">) {
  try {
    const admin = await requireAdmin();
    const rate = checkRateLimit(`admin:${admin.id}`, ADMIN_RATE_LIMIT);
    if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);

    const { id } = await params;
    if (!isValidResourceId(id)) throw new HttpError(404, "NOT_FOUND", "That user doesn't exist.");
    if (!isJsonContentType(request)) throw new HttpError(400, "VALIDATION_ERROR", "Send the status as JSON.");
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new HttpError(400, "VALIDATION_ERROR", "Send the status as JSON.");
    }
    const input = updateUserStatusSchema.parse(payload);

    return ok(await setUserStatus(admin, id, input));
  } catch (error) {
    return errorResponse(error);
  }
}
