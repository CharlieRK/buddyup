import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decideJoinRequest } from "@/lib/requests/client";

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

const APPROVED_BODY = {
  data: {
    id: "r1",
    activityId: "act1",
    status: "APPROVED",
    message: null,
    createdAt: "2026-12-01T15:00:00.000Z",
    activity: { id: "act1", capacity: 4, spotsTaken: 2, status: "OPEN" },
  },
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("decideJoinRequest", () => {
  it.each(["APPROVED", "DECLINED"] as const)(
    "PATCHes status %s to the request's endpoint (US-08 AC2)",
    async (status) => {
      fetchMock.mockResolvedValue(json({ data: { ...APPROVED_BODY.data, status } }));
      await decideJoinRequest("r1", status);
      expect(lastCall()).toEqual({
        url: "/api/v1/requests/r1",
        method: "PATCH",
        contentType: "application/json",
        body: { status },
      });
    },
  );

  it("returns the request and the activity's capacity numbers from the server answer (US-08 AC4)", async () => {
    fetchMock.mockResolvedValue(json(APPROVED_BODY));
    expect(await decideJoinRequest("r1", "APPROVED")).toEqual({
      ok: true,
      request: { id: "r1", status: "APPROVED" },
      activity: { id: "act1", capacity: 4, spotsTaken: 2, status: "OPEN" },
    });
  });

  it("returns the FULL status the server reports after the last spot is filled (US-08 AC4)", async () => {
    fetchMock.mockResolvedValue(
      json({ data: { ...APPROVED_BODY.data, activity: { id: "act1", capacity: 4, spotsTaken: 4, status: "FULL" } } }),
    );
    expect(await decideJoinRequest("r1", "APPROVED")).toMatchObject({
      ok: true,
      activity: { spotsTaken: 4, status: "FULL" },
    });
  });

  it("encodes the request id in the URL (US-08 security)", async () => {
    fetchMock.mockResolvedValue(json(APPROVED_BODY));
    await decideJoinRequest("x/../y", "APPROVED");
    expect(lastCall().url).toBe("/api/v1/requests/x%2F..%2Fy");
  });

  it("returns the HTTP status and error code for a non-2xx answer (US-08 AC3)", async () => {
    fetchMock.mockResolvedValue(json({ error: { code: "ACTIVITY_FULL", message: "Full." } }, 409));
    expect(await decideJoinRequest("r1", "APPROVED")).toEqual({
      ok: false,
      status: 409,
      code: "ACTIVITY_FULL",
    });
  });

  it("returns code UNKNOWN for a non-standard error body (US-08 security)", async () => {
    fetchMock.mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));
    expect(await decideJoinRequest("r1", "DECLINED")).toEqual({ ok: false, status: 502, code: "UNKNOWN" });
  });

  it("fails with UNKNOWN when a 200 answer has no activity numbers, instead of guessing (US-08 AC4)", async () => {
    fetchMock.mockResolvedValue(json({ data: { id: "r1", status: "APPROVED" } }));
    expect(await decideJoinRequest("r1", "APPROVED")).toEqual({ ok: false, status: 200, code: "UNKNOWN" });
  });

  it("returns NETWORK_ERROR with status 0 when fetch rejects and never throws (US-08 security)", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(decideJoinRequest("r1", "APPROVED")).resolves.toEqual({
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
    });
  });
});
