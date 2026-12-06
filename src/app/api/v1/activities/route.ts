import { z } from "zod";
import { HttpError } from "@/lib/api/http-error";
import { readJsonBody } from "@/lib/api/read-json";
import { created, errorResponse, ok } from "@/lib/api/responses";
import { requireUser } from "@/lib/auth/session";
import { createActivity, listUpcomingActivities } from "@/lib/services/activities";
import { createActivitySchema } from "@/lib/validation/activity";
import { parseFeedQuery } from "@/lib/validation/activity-feed";

// The largest valid activity (title 80, description 500, location 120 characters) is about 3 KB
// even in 4-byte characters, but JSON escapes can double that, so the cap leaves room.
const ACTIVITY_MAX_BODY_BYTES = 8192;

export async function POST(request: Request) {
  try {
    const user = await requireUser();

    const payload = await readJsonBody(request, {
      maxBytes: ACTIVITY_MAX_BODY_BYTES,
      message: "Send a valid JSON body.",
    });

    const parsed = createActivitySchema.safeParse(payload);
    if (!parsed.success) {
      throw new HttpError(
        400,
        "VALIDATION_ERROR",
        "Fix the highlighted fields.",
        z.flattenError(parsed.error).fieldErrors,
      );
    }

    return created(await createActivity(user.id, parsed.data));
  } catch (error) {
    return errorResponse(error);
  }
}

// The Explore feed (US-05). Query: ?category=SPORTS&date=today|week|all
export async function GET(request: Request) {
  try {
    const user = await requireUser();

    const parsed = parseFeedQuery(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) {
      const fields = Object.fromEntries(
        Object.entries(parsed.fields).filter((entry): entry is [string, string[]] => entry[1] !== undefined),
      );
      throw new HttpError(400, "VALIDATION_ERROR", "Fix the highlighted filters.", fields);
    }

    return ok(await listUpcomingActivities({ viewerId: user.id, ...parsed.data }));
  } catch (error) {
    return errorResponse(error);
  }
}
