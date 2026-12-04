import { errorResponse, ok, rateLimited } from "@/lib/api/responses";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requireUser } from "@/lib/auth/session";
import { PROFILE_VIEW_RATE_LIMIT, withNoStore } from "@/lib/services/profile-policy";
import { getPublicProfile } from "@/lib/services/users";

// Public profile summary for signed-in students (US-03 AC3). Email, role and status are never
// returned; missing, suspended and malformed ids all answer the same 404.
export async function GET(_request: Request, { params }: RouteContext<"/api/v1/users/[id]">) {
  try {
    const viewer = await requireUser();
    const rate = checkRateLimit(`profile-view:${viewer.id}`, PROFILE_VIEW_RATE_LIMIT);
    if (!rate.allowed) return withNoStore(rateLimited(rate.retryAfterSeconds));

    const { id } = await params;
    return withNoStore(ok(await getPublicProfile(viewer, id)));
  } catch (error) {
    return withNoStore(errorResponse(error));
  }
}
