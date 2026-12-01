import { HttpError } from "@/lib/api/http-error";
import { created, errorResponse } from "@/lib/api/responses";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { createUser } from "@/lib/services/users";
import { signupSchema } from "@/lib/validation/auth";

const SIGNUP_RATE_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 };

// Public on purpose: a person signing up has no session yet, so there is no requireUser() here.
// The rate limit is the first line of defense and runs before the body is read.
export async function POST(request: Request) {
  try {
    const rate = checkRateLimit(`signup:${getClientIp(request)}`, SIGNUP_RATE_LIMIT);
    if (!rate.allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Too many sign-up attempts. Try again later.");
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new HttpError(400, "VALIDATION_ERROR", "Send the sign-up details as JSON.");
    }

    const input = signupSchema.parse(payload);
    return created(await createUser(input));
  } catch (error) {
    return errorResponse(error);
  }
}
