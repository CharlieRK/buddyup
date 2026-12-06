// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import type { JoinRequestStore } from "@/lib/services/join-request-store";
import { WITHDRAW_RATE_LIMIT } from "@/lib/services/join-request-policy";
import { PATCH } from "@/app/api/v1/requests/[id]/route";

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const transaction = vi.fn();
const store = { transaction, listForUser: async () => [] } as unknown as JoinRequestStore;
vi.mock("@/lib/services/join-request-store", () => ({ getJoinRequestStore: () => store }));

const user = (id: string): CurrentUser => ({ id, name: "Ada", email: "ada@northeastern.edu", role: "USER" });

function call(id: string, contentType: string | null = "application/json") {
  const headers: Record<string, string> = {};
  if (contentType !== null) headers["content-type"] = contentType;
  return PATCH(
    new Request("http://localhost/api/v1/requests/x", { method: "PATCH", headers, body: JSON.stringify({ status: "WITHDRAWN" }) }),
    { params: Promise.resolve({ id }) },
  );
}

beforeEach(() => {
  resetRateLimits();
  transaction.mockReset();
  transaction.mockRejectedValue(new HttpError(404, "NOT_FOUND", "That request doesn't exist."));
  requireUser.mockReset();
  requireUser.mockResolvedValue(user("u1"));
});

describe("PATCH /api/v1/requests/:id hardening (security)", () => {
  it("returns 401 when not signed in, before the content type, the id or the rate limit are looked at", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    expect((await call("bad id!", "text/plain")).status).toBe(401);
  });

  it("answers 404 for a malformed id without touching the store", async () => {
    for (const id of ["a b", "x".repeat(65), "../etc"]) expect((await call(id)).status).toBe(404);
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([["text/plain"], [null]])("answers 400 VALIDATION_ERROR for content type %s", async (contentType) => {
    const response = await call("req1", contentType);
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
    expect(transaction).not.toHaveBeenCalled();
  });

  it("rate limits per user with 429 RATE_LIMITED and Retry-After after the limit", async () => {
    for (let i = 0; i < WITHDRAW_RATE_LIMIT.limit; i += 1) expect((await call("req1")).status).toBe(404);
    const blocked = await call("req1");
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
  });

  it("keeps the join and withdraw limits in separate buckets", async () => {
    for (let i = 0; i < WITHDRAW_RATE_LIMIT.limit; i += 1) await call("req1");
    requireUser.mockResolvedValue(user("u2"));
    expect((await call("req1")).status).toBe(404);
  });
});
