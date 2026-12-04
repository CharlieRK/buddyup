import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendJoinRequest, withdrawJoinRequest } from "@/lib/requests/client";

const fetchMock = vi.fn<typeof fetch>();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  return {
    url,
    method: init?.method,
    contentType: new Headers(init?.headers).get("content-type"),
    body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : init?.body,
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sendJoinRequest", () => {
  it("POSTs the message as JSON to the activity's requests endpoint (US-07 AC1)", async () => {
    fetchMock.mockResolvedValue(json({ data: { id: "r1", status: "PENDING" } }, 201));
    const result = await sendJoinRequest("act1", "Can I join?");
    expect(lastCall()).toEqual({
      url: "/api/v1/activities/act1/requests",
      method: "POST",
      contentType: "application/json",
      body: { message: "Can I join?" },
    });
    expect(result).toEqual({ ok: true, request: { id: "r1", status: "PENDING" } });
  });

  it.each([undefined, ""])("omits the message key when the message is %j (US-07 AC1)", async (message) => {
    fetchMock.mockResolvedValue(json({ data: { id: "r1", status: "PENDING" } }, 201));
    await sendJoinRequest("act1", message);
    expect(lastCall().body).toEqual({});
  });

  it("encodes the activity id in the URL (security)", async () => {
    fetchMock.mockResolvedValue(json({ data: { id: "r1", status: "PENDING" } }, 201));
    await sendJoinRequest("a/b?c", "hi");
    expect(lastCall().url).toBe("/api/v1/activities/a%2Fb%3Fc/requests");
  });

  it("returns the HTTP status and error code for a non-2xx answer (US-07 AC3)", async () => {
    fetchMock.mockResolvedValue(
      json({ error: { code: "DUPLICATE_REQUEST", message: "You already asked." } }, 409),
    );
    expect(await sendJoinRequest("act1", "hi")).toEqual({ ok: false, status: 409, code: "DUPLICATE_REQUEST" });
  });

  it("returns code UNKNOWN when the error body is not the standard shape (US-07 AC1)", async () => {
    fetchMock.mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));
    expect(await sendJoinRequest("act1")).toEqual({ ok: false, status: 502, code: "UNKNOWN" });
    fetchMock.mockResolvedValue(json({ oops: true }, 500));
    expect(await sendJoinRequest("act1")).toEqual({ ok: false, status: 500, code: "UNKNOWN" });
  });

  it("returns NETWORK_ERROR with status 0 when fetch rejects and never throws (US-07 AC1)", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(sendJoinRequest("act1", "hi")).resolves.toEqual({
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
    });
  });
});

describe("withdrawJoinRequest", () => {
  it("PATCHes status WITHDRAWN to the request's endpoint (US-07 AC4)", async () => {
    fetchMock.mockResolvedValue(json({ data: { id: "r1", status: "WITHDRAWN" } }));
    const result = await withdrawJoinRequest("r1");
    expect(lastCall()).toEqual({
      url: "/api/v1/requests/r1",
      method: "PATCH",
      contentType: "application/json",
      body: { status: "WITHDRAWN" },
    });
    expect(result).toEqual({ ok: true, request: { id: "r1", status: "WITHDRAWN" } });
  });

  it("encodes the request id in the URL (security)", async () => {
    fetchMock.mockResolvedValue(json({ data: { id: "r1", status: "WITHDRAWN" } }));
    await withdrawJoinRequest("x/../y");
    expect(lastCall().url).toBe("/api/v1/requests/x%2F..%2Fy");
  });

  it("returns the HTTP status and error code for a non-2xx answer (US-07 AC4)", async () => {
    fetchMock.mockResolvedValue(json({ error: { code: "INVALID_STATE", message: "Closed." } }, 409));
    expect(await withdrawJoinRequest("r1")).toEqual({ ok: false, status: 409, code: "INVALID_STATE" });
  });

  it("returns code UNKNOWN for a non-standard error body (US-07 AC4)", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 500 }));
    expect(await withdrawJoinRequest("r1")).toEqual({ ok: false, status: 500, code: "UNKNOWN" });
  });

  it("returns NETWORK_ERROR with status 0 when fetch rejects and never throws (US-07 AC4)", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(withdrawJoinRequest("r1")).resolves.toEqual({
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
    });
  });
});
