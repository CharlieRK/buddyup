// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import { POST } from "@/app/api/v1/auth/signup/route";

// user-store is intentionally NOT mocked here: until the database exists (#1) it must fail closed.
describe("POST /api/v1/auth/signup without a configured user store", () => {
  beforeEach(() => resetRateLimits());

  it("fails closed with a 500 INTERNAL_ERROR (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await POST(
      new Request("http://localhost/api/v1/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
        body: JSON.stringify({
          name: "Ada Lovelace",
          email: "ada@northeastern.edu",
          password: "correct horse",
        }),
      }),
    );
    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("INTERNAL_ERROR");
  });
});
