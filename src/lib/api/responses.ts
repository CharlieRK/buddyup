import { ZodError, z } from "zod";
import { HttpError } from "@/lib/api/http-error";

export function ok<T>(data: T): Response {
  return Response.json({ data }, { status: 200 });
}

export function created<T>(data: T): Response {
  return Response.json({ data }, { status: 201 });
}

function errorBody(code: string, message: string, fields?: Record<string, string[]>) {
  return { error: { code, message, ...(fields ? { fields } : {}) } };
}

export function errorResponse(error: unknown): Response {
  // A 5xx HttpError falls through to the generic response below: its message is internal text.
  if (error instanceof HttpError && error.status < 500) {
    return Response.json(errorBody(error.code, error.message, error.fields), {
      status: error.status,
    });
  }
  if (error instanceof ZodError) {
    const fields = z.flattenError(error).fieldErrors as Record<string, string[]>;
    return Response.json(errorBody("VALIDATION_ERROR", "Check the highlighted fields.", fields), {
      status: 400,
    });
  }
  // Details stay in the server log; the client only gets a generic message.
  // Only the error name and code are logged: messages, stacks and Prisma `meta` can contain query
  // arguments (a participant's message, emails, ids) or connection strings.
  const code =
    typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined;
  console.error("Unhandled API error", {
    errorName: error instanceof Error ? error.name : "NonError",
    code,
  });
  return Response.json(errorBody("INTERNAL_ERROR", "Something went wrong. Try again."), {
    status: 500,
  });
}

// 429 with the standard error body and a Retry-After header (seconds, at least 1).
export function rateLimited(retryAfterSeconds: number): Response {
  return Response.json(errorBody("RATE_LIMITED", "Too many attempts. Try again later."), {
    status: 429,
    headers: { "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))) },
  });
}
