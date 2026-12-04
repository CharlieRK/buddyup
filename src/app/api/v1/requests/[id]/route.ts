import { HttpError } from "@/lib/api/http-error";
import { readJsonBody } from "@/lib/api/read-json";
import { errorResponse, ok, rateLimited } from "@/lib/api/responses";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requireUser } from "@/lib/auth/session";
import {
  DECISION_RATE_LIMIT,
  PATCH_AGGREGATE_RATE_LIMIT,
  WITHDRAW_RATE_LIMIT,
  isJsonContentType,
  isValidResourceId,
} from "@/lib/services/join-request-policy";
import { changeRequestStatus } from "@/lib/services/join-requests";
import { updateJoinRequestSchema } from "@/lib/validation/join-requests";

// The only valid bodies are one short status string, e.g. {"status":"APPROVED"} (about 21 bytes).
const STATUS_MAX_BODY_BYTES = 256;

// One route for every status change; the service decides who may do what (requester withdraws,
// host approves or declines). Throttling is layered: an aggregate per-user limit before the body
// is read, then an operation bucket once the status is known (see join-request-policy.ts).
export async function PATCH(request: Request, context: RouteContext<"/api/v1/requests/[id]">) {
  try {
    // Authentication first, before the body is read.
    const user = await requireUser();

    const aggregate = checkRateLimit(`patch:${user.id}`, PATCH_AGGREGATE_RATE_LIMIT);
    if (!aggregate.allowed) return rateLimited(aggregate.retryAfterSeconds);

    if (!isJsonContentType(request)) {
      throw new HttpError(400, "VALIDATION_ERROR", "Send the new status as JSON.");
    }
    const { id } = await context.params;
    if (!isValidResourceId(id)) throw new HttpError(404, "NOT_FOUND", "That request doesn't exist.");

    const payload = await readJsonBody(request, { maxBytes: STATUS_MAX_BODY_BYTES, message: "Send the new status as JSON." });
    const input = updateJoinRequestSchema.parse(payload);

    const isDecision = input.status !== "WITHDRAWN";
    const rate = isDecision
      ? checkRateLimit(`decision:${user.id}`, DECISION_RATE_LIMIT)
      : checkRateLimit(`withdraw:${user.id}`, WITHDRAW_RATE_LIMIT);
    if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);

    return ok(await changeRequestStatus(user, id, input.status));
  } catch (error) {
    return errorResponse(error);
  }
}
