import { readJsonBody } from "@/lib/api/read-json";
import { errorResponse, ok, rateLimited } from "@/lib/api/responses";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { requireUser } from "@/lib/auth/session";
import {
  PROFILE_MAX_BODY_BYTES,
  PROFILE_READ_RATE_LIMIT,
  PROFILE_UPDATE_RATE_LIMIT,
  withNoStore,
} from "@/lib/services/profile-policy";
import { getMyProfile, updateMyProfile } from "@/lib/services/users";
import { updateProfileSchemaFor } from "@/lib/validation/users";

export async function GET() {
  try {
    const user = await requireUser();
    const rate = checkRateLimit(`profile-read:${user.id}`, PROFILE_READ_RATE_LIMIT);
    if (!rate.allowed) return withNoStore(rateLimited(rate.retryAfterSeconds));

    return withNoStore(ok(await getMyProfile(user)));
  } catch (error) {
    return withNoStore(errorResponse(error));
  }
}

export async function PATCH(request: Request) {
  try {
    // Authentication first, before the body is read.
    const user = await requireUser();
    const rate = checkRateLimit(`profile-update:${user.id}`, PROFILE_UPDATE_RATE_LIMIT);
    if (!rate.allowed) return withNoStore(rateLimited(rate.retryAfterSeconds));

    const payload = await readJsonBody(request, {
      maxBytes: PROFILE_MAX_BODY_BYTES,
      message: "Send your profile as JSON.",
    });
    // Built per request so the graduation-year window follows the calendar on a long-lived server.
    const input = updateProfileSchemaFor(new Date().getUTCFullYear()).parse(payload);

    return withNoStore(ok(await updateMyProfile(user, input)));
  } catch (error) {
    return withNoStore(errorResponse(error));
  }
}
