import { errorResponse, ok, rateLimited } from "@/lib/api/responses";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requireAdmin } from "@/lib/auth/session";
import { listOpenReports } from "@/lib/services/admin";
import { ADMIN_RATE_LIMIT } from "@/lib/services/admin-policy";

export async function GET() {
  try {
    const admin = await requireAdmin();
    const rate = checkRateLimit(`admin:${admin.id}`, ADMIN_RATE_LIMIT);
    if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);

    const response = ok(await listOpenReports(admin));
    // Reporter identities: never cache in shared or browser caches.
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
