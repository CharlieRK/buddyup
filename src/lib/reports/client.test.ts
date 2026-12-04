import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendReport } from "@/lib/reports/client";

const fetchMock = vi.fn<typeof fetch>();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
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

describe("sendReport", () => {
  it("POSTs the report as JSON to /api/v1/reports (US-12 AC2)", async () => {
    fetchMock.mockResolvedValue(json({ data: { id: "rep1" } }, 201));
    const result = await sendReport("ACTIVITY", "act1", "SPAM", "Posts ads");
    expect(lastCall()).toEqual({
      url: "/api/v1/reports",
      method: "POST",
      contentType: "application/json",
      body: { targetType: "ACTIVITY", targetId: "act1", reason: "SPAM", details: "Posts ads" },
    });
    expect(result).toEqual({ ok: true });
  });

  it("trims the details (US-12 AC2)", async () => {
    fetchMock.mockResolvedValue(json({ data: {} }, 201));
    await sendReport("USER", "u9", "HARASSMENT", "  rude  ");
    expect(lastCall().body).toEqual({ targetType: "USER", targetId: "u9", reason: "HARASSMENT", details: "rude" });
  });

  it.each([undefined, "", "   "])("omits the details key when details are %j (US-12 AC2)", async (details) => {
    fetchMock.mockResolvedValue(json({ data: {} }, 201));
    await sendReport("ACTIVITY", "act1", "OTHER", details);
    expect(lastCall().body).toEqual({ targetType: "ACTIVITY", targetId: "act1", reason: "OTHER" });
  });

  it("returns the HTTP status and error code for a non-2xx answer (US-12 AC3)", async () => {
    fetchMock.mockResolvedValue(json({ error: { code: "ALREADY_REPORTED", message: "Already." } }, 409));
    expect(await sendReport("ACTIVITY", "act1", "SPAM")).toEqual({
      ok: false,
      status: 409,
      code: "ALREADY_REPORTED",
    });
  });

  it("returns code UNKNOWN when the error body is not the standard shape (US-12 AC2)", async () => {
    fetchMock.mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));
    expect(await sendReport("ACTIVITY", "act1", "SPAM")).toEqual({ ok: false, status: 502, code: "UNKNOWN" });
    fetchMock.mockResolvedValue(json({ oops: true }, 500));
    expect(await sendReport("ACTIVITY", "act1", "SPAM")).toEqual({ ok: false, status: 500, code: "UNKNOWN" });
  });

  it("returns NETWORK_ERROR with status 0 when fetch rejects and never throws (US-12 AC2)", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(sendReport("ACTIVITY", "act1", "SPAM")).resolves.toEqual({
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
    });
  });
});
