// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { byteLength, escapeAll, padToBytes, spyOnBody } from "@/lib/api/body-spy.testing";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import { POST } from "@/app/api/v1/activities/[id]/requests/route";

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const requestToJoin = vi.fn();
vi.mock("@/lib/services/join-requests", () => ({
  requestToJoin: (...args: unknown[]) => requestToJoin(...args),
  listRequestsForHost: async () => [],
}));

const USER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };
const VALID = '{"message":"hi"}';
const ctx = { params: Promise.resolve({ id: "act1" }) };

function build(body: string, headers: Record<string, string> = { "content-type": "application/json" }) {
  return new Request("http://localhost/api/v1/activities/act1/requests", { method: "POST", headers, body });
}
const call = (request: Request) => POST(request, ctx);

beforeEach(() => {
  resetRateLimits();
  requestToJoin.mockReset();
  requestToJoin.mockResolvedValue({ id: "r1", status: "PENDING" });
  requireUser.mockReset();
  requireUser.mockResolvedValue(USER);
});

describe("POST /api/v1/activities/:id/requests body hardening (#19)", () => {
  it("accepts a body of exactly 4096 bytes (#19 join limit)", async () => {
    const body = padToBytes(VALID, 4096);
    expect(byteLength(body)).toBe(4096);
    expect((await call(build(body))).status).toBe(201);
  });

  it("rejects a body of 4097 bytes with 400 VALIDATION_ERROR (#19 join limit)", async () => {
    const response = await call(build(padToBytes(VALID, 4097)));
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(json.error.message).toBe("The request is too large.");
    expect(requestToJoin).not.toHaveBeenCalled();
  });

  it("accepts a 200-character message, fully \\u-escaped (#19 join worst case)", async () => {
    const message = "m".repeat(200);
    const body = `{"message":"${escapeAll(message)}"}`;
    expect(byteLength(body)).toBeLessThanOrEqual(4096);
    expect((await call(build(body))).status).toBe(201);
    expect(requestToJoin).toHaveBeenCalledWith(USER, "act1", { message });
  });

  it.each([["text/plain"], ["application/json-evil"]])(
    "keeps the existing message for content type %s (#19 join content type)",
    async (contentType) => {
      const response = await call(build(VALID, { "content-type": contentType }));
      expect(response.status).toBe(400);
      expect((await response.json()).error.message).toBe("Send the request details as JSON.");
    },
  );

  it("returns 401 when not signed in and never touches the body (#19 join order)", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const spy = spyOnBody(build(VALID));
    expect((await call(spy.request)).status).toBe(401);
    expect(spy.reads).toEqual([]);
  });

  it("returns 429 with Retry-After and never touches the body when rate limited (#19 join order)", async () => {
    for (let i = 0; i < 10; i += 1) expect((await call(build(VALID))).status).toBe(201);
    const spy = spyOnBody(build(VALID));
    const response = await call(spy.request);
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(spy.reads).toEqual([]);
  });
});
