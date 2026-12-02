import { z } from "zod";
import { HttpError } from "@/lib/api/http-error";
import { created, errorResponse } from "@/lib/api/responses";
import { requireUser } from "@/lib/auth/session";
import { createActivity } from "@/lib/services/activities";
import { createActivitySchema } from "@/lib/validation/activity";

export async function POST(request: Request) {
  try {
    const user = await requireUser();

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new HttpError(400, "VALIDATION_ERROR", "Send a valid JSON body.");
    }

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

// TODO(#8): red-phase stub.
export async function GET(_request: Request): Promise<Response> {
  throw new Error("not implemented");
}
