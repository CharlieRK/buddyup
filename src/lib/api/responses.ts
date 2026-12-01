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
  if (error instanceof HttpError) {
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
  console.error("Unhandled API error", error);
  return Response.json(errorBody("INTERNAL_ERROR", "Something went wrong. Try again."), {
    status: 500,
  });
}
