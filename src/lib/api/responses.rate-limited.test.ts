// @vitest-environment node
import { describe, expect, it } from "vitest";
import { rateLimited } from "@/lib/api/responses";

describe("rateLimited", () => {
  it("answers 429 with a Retry-After header and a RATE_LIMITED error body (rate limit)", async () => {
    const response = rateLimited(120);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(typeof body.error.message).toBe("string");
    expect(body.error.message.length).toBeGreaterThan(0);
  });

  it.each([
    [0, "1"],
    [-5, "1"],
    [0.2, "1"],
    [1.2, "2"],
    [899.01, "900"],
  ])("rounds %s seconds up to a Retry-After of at least 1 (rate limit)", (input, expected) => {
    expect(rateLimited(input).headers.get("Retry-After")).toBe(expected);
  });
});
