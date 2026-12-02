// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/openapi.json/route";
import { openApiSpec } from "@/lib/openapi/spec";

// This route is public on purpose (#18): it serves documentation, reads no data and calls no
// service, so it has no "returns 401 when not signed in" case. The API it describes keeps its own
// auth checks, and those routes' tests cover the 401s.
describe("GET /api/openapi.json", () => {
  it("serves the OpenAPI document as JSON (#18 AC1)", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual(JSON.parse(JSON.stringify(openApiSpec)));
  });

  it("answers without a session, so tools and the mobile app can read it (#18)", async () => {
    const body = (await GET().json()) as { openapi: string; paths: Record<string, unknown> };
    expect(body.openapi).toBe("3.1.0");
    expect(Object.keys(body.paths)).toContain("/api/v1/activities");
  });
});
