// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import { POST } from "@/app/api/v1/reports/route";

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));
// The real report store is deliberately not mocked: until a database store exists it must fail closed.

beforeEach(() => {
  resetRateLimits();
  requireUser.mockResolvedValue({ id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" });
});

describe("POST /api/v1/reports with no configured store (security)", () => {
  it("answers 500 INTERNAL_ERROR and does not leak the configuration message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await POST(
      new Request("http://localhost/api/v1/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetType: "ACTIVITY", targetId: "act1", reason: "SPAM" }),
      }),
    );
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("not configured");
  });
});
