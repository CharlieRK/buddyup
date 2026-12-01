import { readJsonBody } from "@/lib/api/read-json";
import { HttpError } from "@/lib/api/http-error";
import { created, errorResponse, rateLimited } from "@/lib/api/responses";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { createUser } from "@/lib/services/users";
import { signupSchema } from "@/lib/validation/auth";

// 4 KB fits the largest valid sign-up with every character JSON-escaped (about 2.4 KB).
const SIGNUP_MAX_BODY_BYTES = 4096;
const SIGNUP_RATE_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 };

// Public on purpose: a person signing up has no session yet, so there is no requireUser() here.
// The rate limit is the first line of defense and runs before the body is read.
export async function POST(request: Request) {
  try {
    const rate = checkRateLimit(`signup:${getClientIp(request)}`, SIGNUP_RATE_LIMIT);
    if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);

    const payload = await readJsonBody(request, {
      maxBytes: SIGNUP_MAX_BODY_BYTES,
      message: "Send the sign-up details as JSON.",
    });

    const input = signupSchema.parse(payload);
    return created(await createUser(input));
  } catch (error) {
    return errorResponse(error);
  }
}
