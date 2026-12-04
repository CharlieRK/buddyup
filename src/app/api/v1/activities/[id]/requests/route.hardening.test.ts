// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import type { JoinRequestStore } from "@/lib/services/join-request-store";
import { JOIN_RATE_LIMIT } from "@/lib/services/join-request-policy";
import { POST } from "@/app/api/v1/activities/[id]/requests/route";

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const transaction = vi.fn();
const store = { transaction, listForUser: async () => [] } as unknown as JoinRequestStore;
vi.mock("@/lib/services/join-request-store", () => ({ getJoinRequestStore: () => store }));

const user = (id: string): CurrentUser => ({ id, name: "Ada", email: "ada@northeastern.edu", role: "USER" });

function call(id: string, init: { contentType?: string | null; body?: string } = {}) {
  const headers: Record<string, string> = {};
  if (init.contentType !== null) headers["content-type"] = init.contentType ?? "application/json";
  return POST(new Request("http://localhost/api/v1/activities/x/requests", { method: "POST", headers, body: init.body ?? "{}" }), {
    params: Promise.resolve({ id }),
  });
}

beforeEach(() => {
  resetRateLimits();
  transaction.mockReset();
  transaction.mockRejectedValue(new HttpError(404, "NOT_FOUND", "That activity doesn't exist."));
  requireUser.mockReset();
  requireUser.mockResolvedValue(user("u1"));
});

describe("POST /api/v1/activities/:id/requests hardening (security)", () => {
  it("returns 401 when not signed in, before the content type, the id or the rate limit are looked at", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const response = await call("bad id!", { contentType: "text/plain" });
    expect(response.status).toBe(401);
  });

  it("answers 404 for a malformed id without touching the store", async () => {
    for (const id of ["a b", "x".repeat(65), "a;b"]) expect((await call(id)).status).toBe(404);
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([["text/plain"], ["application/x-www-form-urlencoded"], [null]])(
    "answers 400 VALIDATION_ERROR for content type %s",
    async (contentType) => {
      const response = await call("act1", { contentType });
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it("accepts application/json with a charset", async () => {
    const response = await call("act1", { contentType: "application/json; charset=utf-8" });
    expect(response.status).toBe(404); // reached the service (mocked store says not found)
    expect(transaction).toHaveBeenCalled();
  });

  it("rate limits per user with 429 RATE_LIMITED and Retry-After after the limit", async () => {
    for (let i = 0; i < JOIN_RATE_LIMIT.limit; i += 1) expect((await call("act1")).status).toBe(404);
    const blocked = await call("act1");
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
  });

  it("limits each user separately, so one user cannot block another (no shared bucket)", async () => {
    for (let i = 0; i < JOIN_RATE_LIMIT.limit + 1; i += 1) await call("act1");
    requireUser.mockResolvedValue(user("u2"));
    expect((await call("act1")).status).toBe(404);
  });

  it("counts requests that fail validation too, so bad requests cannot be spammed (rate limit)", async () => {
    for (let i = 0; i < JOIN_RATE_LIMIT.limit; i += 1) await call("act1", { contentType: "text/plain" });
    expect((await call("act1")).status).toBe(429);
  });
});
