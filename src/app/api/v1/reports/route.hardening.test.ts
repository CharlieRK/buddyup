// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import type { ReportStore } from "@/lib/services/report-store";
import { REPORT_RATE_LIMIT } from "@/lib/services/report-policy";
import { POST } from "@/app/api/v1/reports/route";

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const findTarget = vi.fn<ReportStore["findTarget"]>();
const store: ReportStore = {
  findTarget,
  findReport: async () => null,
  createReport: async () => {
    throw new Error("unused");
  },
};
vi.mock("@/lib/services/report-store", () => ({ getReportStore: () => store }));

const user = (id: string): CurrentUser => ({ id, name: "Ada", email: "ada@northeastern.edu", role: "USER" });
const BODY = JSON.stringify({ targetType: "ACTIVITY", targetId: "act1", reason: "SPAM" });

function call(init: { contentType?: string | null; body?: string } = {}) {
  const headers: Record<string, string> = {};
  if (init.contentType !== null) headers["content-type"] = init.contentType ?? "application/json";
  return POST(new Request("http://localhost/api/v1/reports", { method: "POST", headers, body: init.body ?? BODY }));
}

beforeEach(() => {
  resetRateLimits();
  findTarget.mockReset();
  findTarget.mockResolvedValue(null);
  requireUser.mockReset();
  requireUser.mockResolvedValue(user("u1"));
});

describe("POST /api/v1/reports hardening (security)", () => {
  it("returns 401 when not signed in, before the content type and the rate limit", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const response = await call({ contentType: "text/plain" });
    expect(response.status).toBe(401);
    expect(findTarget).not.toHaveBeenCalled();
  });

  it.each([["text/plain"], ["application/x-www-form-urlencoded"], [null]])(
    "answers 400 VALIDATION_ERROR for content type %s",
    async (contentType) => {
      const response = await call({ contentType });
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
      expect(findTarget).not.toHaveBeenCalled();
    },
  );

  it("accepts application/json with a charset", async () => {
    const response = await call({ contentType: "application/json; charset=utf-8" });
    expect(response.status).toBe(404); // reached the service (mocked store has no target)
    expect(findTarget).toHaveBeenCalled();
  });

  it("rate limits per user with 429 RATE_LIMITED and Retry-After after the limit", async () => {
    for (let i = 0; i < REPORT_RATE_LIMIT.limit; i += 1) expect((await call()).status).toBe(404);
    const blocked = await call();
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
  });

  it("limits each user separately (no shared bucket)", async () => {
    for (let i = 0; i < REPORT_RATE_LIMIT.limit + 1; i += 1) await call();
    requireUser.mockResolvedValue(user("u2"));
    expect((await call()).status).toBe(404);
  });

  it("counts requests that fail validation too, so bad requests cannot be spammed", async () => {
    for (let i = 0; i < REPORT_RATE_LIMIT.limit; i += 1) await call({ contentType: "text/plain" });
    expect((await call()).status).toBe(429);
  });
});
