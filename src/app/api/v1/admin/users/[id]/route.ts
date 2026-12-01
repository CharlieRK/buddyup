import { HttpError } from "@/lib/api/http-error";
import { readJsonBody } from "@/lib/api/read-json";
import { errorResponse, ok, rateLimited } from "@/lib/api/responses";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requireAdmin } from "@/lib/auth/session";
import { setUserStatus } from "@/lib/services/admin";
import { ADMIN_MAX_BODY_BYTES, ADMIN_RATE_LIMIT, withNoStore } from "@/lib/services/admin-policy";
import { isValidResourceId } from "@/lib/services/join-request-policy";
import { updateUserStatusSchema } from "@/lib/validation/admin";

// Suspend or reactivate an account. Reactivation is API-only (no dashboard button).
export async function PATCH(request: Request, { params }: RouteContext<"/api/v1/admin/users/[id]">) {
  try {
    const admin = await requireAdmin();
    const rate = checkRateLimit(`admin:${admin.id}`, ADMIN_RATE_LIMIT);
    if (!rate.allowed) return withNoStore(rateLimited(rate.retryAfterSeconds));

    const { id } = await params;
    if (!isValidResourceId(id)) throw new HttpError(404, "NOT_FOUND", "That user doesn't exist.");
    const payload = await readJsonBody(request, { maxBytes: ADMIN_MAX_BODY_BYTES, message: "Send the status as JSON." });
    const input = updateUserStatusSchema.parse(payload);

    return withNoStore(ok(await setUserStatus(admin, id, input)));
  } catch (error) {
    return withNoStore(errorResponse(error));
  }
}
