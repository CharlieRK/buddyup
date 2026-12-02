import { openApiSpec } from "@/lib/openapi/spec";

// Public on purpose (#18): documentation only, no data and no service call. The API it describes
// checks auth on every route itself.
export function GET(): Response {
  return Response.json(openApiSpec);
}
