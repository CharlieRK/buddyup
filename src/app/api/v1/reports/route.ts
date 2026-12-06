import { readJsonBody } from "@/lib/api/read-json";
import { HttpError } from "@/lib/api/http-error";
import { created, errorResponse, rateLimited } from "@/lib/api/responses";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requireUser } from "@/lib/auth/session";
import { isJsonContentType, isValidResourceId } from "@/lib/services/join-request-policy";
import { REPORT_RATE_LIMIT } from "@/lib/services/report-policy";
import { createReport } from "@/lib/services/reports";
import { createReportSchema } from "@/lib/validation/reports";

// 4 KB fits 500-character details plus a 64-character target id, all JSON-escaped (about 3.6 KB).
const REPORT_MAX_BODY_BYTES = 4096;

const NOT_FOUND = () => new HttpError(404, "NOT_FOUND", "That doesn't exist.");

export async function POST(request: Request) {
  try {
    // Authentication first, before the body is read.
    const user = await requireUser();

    const rate = checkRateLimit(`report:${user.id}`, REPORT_RATE_LIMIT);
    if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);

    if (!isJsonContentType(request)) {
      throw new HttpError(400, "VALIDATION_ERROR", "Send the report as JSON.");
    }
    const payload = await readJsonBody(request, { maxBytes: REPORT_MAX_BODY_BYTES, message: "Send the report as JSON." });

    // A malformed id gets the same 404 as a missing target, so ids can't be probed.
    if (
      typeof payload === "object" &&
      payload !== null &&
      "targetId" in payload &&
      typeof payload.targetId === "string" &&
      !isValidResourceId(payload.targetId)
    ) {
      throw NOT_FOUND();
    }
    const input = createReportSchema.parse(payload);

    return created(await createReport(user, input));
  } catch (error) {
    return errorResponse(error);
  }
}
