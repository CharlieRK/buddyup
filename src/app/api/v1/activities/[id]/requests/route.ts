import { readJsonBody } from "@/lib/api/read-json";
import { HttpError } from "@/lib/api/http-error";
import { created, errorResponse, ok, rateLimited } from "@/lib/api/responses";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requireUser } from "@/lib/auth/session";
import {
  HOST_LIST_RATE_LIMIT,
  JOIN_RATE_LIMIT,
  isJsonContentType,
  isValidResourceId,
} from "@/lib/services/join-request-policy";
import { listRequestsForHost, requestToJoin } from "@/lib/services/join-requests";
import { createJoinRequestSchema } from "@/lib/validation/join-requests";

// 4 KB fits a 200-character message with every character JSON-escaped (about 1.3 KB).
const JOIN_MAX_BODY_BYTES = 4096;

export async function POST(request: Request, context: RouteContext<"/api/v1/activities/[id]/requests">) {
  try {
    // Authentication first, before the body is read.
    const user = await requireUser();

    const rate = checkRateLimit(`join:${user.id}`, JOIN_RATE_LIMIT);
    if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);

    if (!isJsonContentType(request)) {
      throw new HttpError(400, "VALIDATION_ERROR", "Send the request details as JSON.");
    }
    const { id } = await context.params;
    if (!isValidResourceId(id)) throw new HttpError(404, "NOT_FOUND", "That activity doesn't exist.");

    const payload = await readJsonBody(request, { maxBytes: JOIN_MAX_BODY_BYTES, message: "Send the request details as JSON." });
    const input = createJoinRequestSchema.parse(payload);

    return created(await requestToJoin(user, id, input));
  } catch (error) {
    return errorResponse(error);
  }
}

// Host only: pending requests with each requester's profile summary (never email).
export async function GET(_request: Request, context: RouteContext<"/api/v1/activities/[id]/requests">) {
  try {
    // Authentication first.
    const user = await requireUser();

    const rate = checkRateLimit(`host-list:${user.id}`, HOST_LIST_RATE_LIMIT);
    if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);

    const { id } = await context.params;
    if (!isValidResourceId(id)) throw new HttpError(404, "NOT_FOUND", "That activity doesn't exist.");

    return ok(await listRequestsForHost(user, id));
  } catch (error) {
    return errorResponse(error);
  }
}
