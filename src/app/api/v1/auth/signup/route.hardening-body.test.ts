// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { byteLength, escapeAll, padToBytes, spyOnBody } from "@/lib/api/body-spy.testing";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import { POST } from "@/app/api/v1/auth/signup/route";

const createUser = vi.fn();
vi.mock("@/lib/services/users", () => ({ createUser: (input: unknown) => createUser(input) }));

const VALID = '{"name":"Ada Lovelace","email":"ada@northeastern.edu","password":"correct horse"}';

function build(body: string, headers: Record<string, string> = { "content-type": "application/json" }, ip = "203.0.113.9") {
  return new Request("http://localhost/api/v1/auth/signup", {
    method: "POST",
    headers: { "x-forwarded-for": ip, ...headers },
    body,
  });
}

beforeEach(() => {
  resetRateLimits();
  createUser.mockReset();
  createUser.mockResolvedValue({ id: "u1", name: "Ada", email: "ada@northeastern.edu" });
});

describe("POST /api/v1/auth/signup body hardening (#19)", () => {
  it("accepts a body of exactly 4096 bytes (#19 signup limit)", async () => {
    const body = padToBytes(VALID, 4096);
    expect(byteLength(body)).toBe(4096);
    expect((await POST(build(body))).status).toBe(201);
  });

  it("rejects a body of 4097 bytes with 400 VALIDATION_ERROR (#19 signup limit)", async () => {
    const response = await POST(build(padToBytes(VALID, 4097)));
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(json.error.message).toBe("The request is too large.");
    expect(createUser).not.toHaveBeenCalled();
  });

  it("accepts worst-case valid input, fully \\u-escaped (#19 signup worst case)", async () => {
    const name = "n".repeat(60);
    const email = `${"a".repeat(237)}@northeastern.edu`;
    expect(email).toHaveLength(254);
    const password = "p".repeat(72);
    const body = `{"name":"${escapeAll(name)}","email":"${escapeAll(email)}","password":"${escapeAll(password)}"}`;
    expect(byteLength(body)).toBeLessThanOrEqual(4096);
    const response = await POST(build(body));
    expect(response.status).toBe(201);
    expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ name, email, password }));
  });

  it.each([["text/plain"], ["application/x-www-form-urlencoded"], ["application/json-evil"]])(
    "rejects content type %s with the JSON message (#19 signup content type)",
    async (contentType) => {
      const response = await POST(build(VALID, { "content-type": contentType }));
      expect(response.status).toBe(400);
      const json = await response.json();
      expect(json.error.code).toBe("VALIDATION_ERROR");
      expect(json.error.message).toBe("Send the sign-up details as JSON.");
      expect(createUser).not.toHaveBeenCalled();
    },
  );

  it("rejects a missing content type with the JSON message (#19 signup content type)", async () => {
    // A ReadableStream body gets no default content type, unlike a string body.
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(VALID));
        controller.close();
      },
    });
    const request = new Request("http://localhost/api/v1/auth/signup", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.9" },
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect(request.headers.get("content-type")).toBeNull();
    const response = await POST(request);
    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toBe("Send the sign-up details as JSON.");
  });

  it("accepts application/json; charset=utf-8 (#19 signup content type)", async () => {
    expect((await POST(build(VALID, { "content-type": "application/json; charset=utf-8" }))).status).toBe(201);
  });

  it("rate limits first and never touches the body when limited (#19 signup order)", async () => {
    for (let i = 0; i < 5; i += 1) expect((await POST(build(VALID))).status).toBe(201);
    const spy = spyOnBody(build(VALID));
    const response = await POST(spy.request);
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(spy.reads).toEqual([]);
  });
});
