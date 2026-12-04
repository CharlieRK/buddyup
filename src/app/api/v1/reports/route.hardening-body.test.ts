// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { byteLength, escapeAll, padToBytes, spyOnBody } from "@/lib/api/body-spy.testing";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import { POST } from "@/app/api/v1/reports/route";

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const createReport = vi.fn();
vi.mock("@/lib/services/reports", () => ({ createReport: (...args: unknown[]) => createReport(...args) }));

const USER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };
const VALID = '{"targetType":"ACTIVITY","targetId":"act1","reason":"SPAM"}';

function build(body: string, headers: Record<string, string> = { "content-type": "application/json" }) {
  return new Request("http://localhost/api/v1/reports", { method: "POST", headers, body });
}

beforeEach(() => {
  resetRateLimits();
  createReport.mockReset();
  createReport.mockResolvedValue({ id: "rep1" });
  requireUser.mockReset();
  requireUser.mockResolvedValue(USER);
});

describe("POST /api/v1/reports body hardening (#19)", () => {
  it("accepts a body of exactly 4096 bytes (#19 report limit)", async () => {
    const body = padToBytes(VALID, 4096);
    expect(byteLength(body)).toBe(4096);
    expect((await POST(build(body))).status).toBe(201);
  });

  it("rejects a body of 4097 bytes with 400 VALIDATION_ERROR (#19 report limit)", async () => {
    const response = await POST(build(padToBytes(VALID, 4097)));
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(json.error.message).toBe("The request is too large.");
    expect(createReport).not.toHaveBeenCalled();
  });

  it("accepts 500-character details and a 64-character targetId, fully \\u-escaped (#19 report worst case)", async () => {
    const details = "d".repeat(500);
    const targetId = "t".repeat(64);
    const body = `{"targetType":"ACTIVITY","targetId":"${escapeAll(targetId)}","reason":"OTHER","details":"${escapeAll(details)}"}`;
    expect(byteLength(body)).toBeLessThanOrEqual(4096);
    expect((await POST(build(body))).status).toBe(201);
    expect(createReport).toHaveBeenCalledWith(USER, expect.objectContaining({ targetId, details }));
  });

  it.each([["text/plain"], ["application/json-evil"]])(
    "keeps the existing message for content type %s (#19 report content type)",
    async (contentType) => {
      const response = await POST(build(VALID, { "content-type": contentType }));
      expect(response.status).toBe(400);
      expect((await response.json()).error.message).toBe("Send the report as JSON.");
    },
  );

  it("returns 401 when not signed in and never touches the body (#19 report order)", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const spy = spyOnBody(build(VALID));
    expect((await POST(spy.request)).status).toBe(401);
    expect(spy.reads).toEqual([]);
  });

  it("returns 429 with Retry-After and never touches the body when rate limited (#19 report order)", async () => {
    for (let i = 0; i < 10; i += 1) expect((await POST(build(VALID))).status).toBe(201);
    const spy = spyOnBody(build(VALID));
    const response = await POST(spy.request);
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(spy.reads).toEqual([]);
  });
});
