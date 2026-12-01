import { errorResponse, ok, rateLimited } from "@/lib/api/responses";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requireAdmin } from "@/lib/auth/session";
import { listOpenReports } from "@/lib/services/admin";
import { ADMIN_RATE_LIMIT, withNoStore } from "@/lib/services/admin-policy";

export async function GET() {
  try {
    const admin = await requireAdmin();
    const rate = checkRateLimit(`admin:${admin.id}`, ADMIN_RATE_LIMIT);
    if (!rate.allowed) return withNoStore(rateLimited(rate.retryAfterSeconds));

    return withNoStore(ok(await listOpenReports(admin)));
  } catch (error) {
    return withNoStore(errorResponse(error));
  }
}
