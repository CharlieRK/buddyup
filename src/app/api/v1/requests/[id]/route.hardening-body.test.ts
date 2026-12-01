// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { byteLength, escapeAll, padToBytes, spyOnBody } from "@/lib/api/body-spy.testing";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import { PATCH } from "@/app/api/v1/requests/[id]/route";

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const changeRequestStatus = vi.fn();
vi.mock("@/lib/services/join-requests", () => ({
  changeRequestStatus: (...args: unknown[]) => changeRequestStatus(...args),
}));

const USER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };
const APPROVE = '{"status":"APPROVED"}';
const WITHDRAW = '{"status":"WITHDRAWN"}';
const ctx = { params: Promise.resolve({ id: "req1" }) };

function build(body: string, headers: Record<string, string> = { "content-type": "application/json" }) {
  return new Request("http://localhost/api/v1/requests/req1", { method: "PATCH", headers, body });
}
const call = (request: Request) => PATCH(request, ctx);

beforeEach(() => {
  resetRateLimits();
  changeRequestStatus.mockReset();
  changeRequestStatus.mockResolvedValue({ id: "req1", status: "APPROVED" });
  requireUser.mockReset();
  requireUser.mockResolvedValue(USER);
});

describe("PATCH /api/v1/requests/:id body hardening (#19)", () => {
  it("accepts a body of exactly 256 bytes (#19 status limit)", async () => {
    const body = padToBytes(APPROVE, 256);
    expect(byteLength(body)).toBe(256);
    expect((await call(build(body))).status).toBe(200);
  });

  it("rejects a body of 257 bytes with 400 VALIDATION_ERROR (#19 status limit)", async () => {
    const response = await call(build(padToBytes(APPROVE, 257)));
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(json.error.message).toBe("The request is too large.");
    expect(changeRequestStatus).not.toHaveBeenCalled();
  });

  it("accepts the plain and the fully \\u-escaped status update (#19 status worst case)", async () => {
    expect((await call(build(APPROVE))).status).toBe(200);
    const escaped = `{"status":"${escapeAll("APPROVED")}"}`;
    expect(byteLength(escaped)).toBeLessThanOrEqual(256);
    expect((await call(build(escaped))).status).toBe(200);
    expect(changeRequestStatus).toHaveBeenLastCalledWith(USER, "req1", "APPROVED");
  });

  it.each([["text/plain"], ["application/json-evil"]])(
    "keeps the existing message for content type %s (#19 status content type)",
    async (contentType) => {
      const response = await call(build(APPROVE, { "content-type": contentType }));
      expect(response.status).toBe(400);
      expect((await response.json()).error.message).toBe("Send the new status as JSON.");
    },
  );

  it("returns 401 when not signed in and never touches the body (#19 status order)", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const spy = spyOnBody(build(APPROVE));
    expect((await call(spy.request)).status).toBe(401);
    expect(spy.reads).toEqual([]);
  });

  it("returns 429 with Retry-After from the aggregate limit without touching the body (#19 status order)", async () => {
    // Content-type failures still count toward the aggregate bucket, so this is cheap to fill.
    for (let i = 0; i < 100; i += 1) await call(build(APPROVE, { "content-type": "text/plain" }));
    const spy = spyOnBody(build(APPROVE));
    const response = await call(spy.request);
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(spy.reads).toEqual([]);
    expect(changeRequestStatus).not.toHaveBeenCalled();
  });

  it("still applies the withdraw limit separately after the body is read (#19 status order)", async () => {
    for (let i = 0; i < 30; i += 1) expect((await call(build(WITHDRAW))).status).toBe(200);
    const blocked = await call(build(WITHDRAW));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(changeRequestStatus).toHaveBeenCalledTimes(30);
    // The decision bucket is separate from the withdraw bucket.
    expect((await call(build(APPROVE))).status).toBe(200);
  });

  it("still applies the decision limit separately after the body is read (#19 status order)", async () => {
    for (let i = 0; i < 60; i += 1) expect((await call(build(APPROVE))).status).toBe(200);
    const blocked = await call(build(APPROVE));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(changeRequestStatus).toHaveBeenCalledTimes(60);
    expect((await call(build(WITHDRAW))).status).toBe(200);
  });
});
