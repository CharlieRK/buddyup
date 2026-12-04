import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveReportRequest } from "@/lib/admin/client";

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

describe("resolveReportRequest", () => {
  it("PATCHes the action as JSON to /api/v1/admin/reports/:id (US-13 AC3)", async () => {
    fetchMock.mockResolvedValue(
      json({ data: { id: "rep1", status: "DISMISSED", action: "DISMISS", resolvedById: "admin1" } }),
    );
    await resolveReportRequest("rep1", "DISMISS");
    expect(lastCall()).toEqual({
      url: "/api/v1/admin/reports/rep1",
      method: "PATCH",
      contentType: "application/json",
      body: { action: "DISMISS" },
    });
  });

  it.each([
    ["DISMISS", "DISMISSED"],
    ["REMOVE_ACTIVITY", "ACTIONED"],
    ["SUSPEND_USER", "ACTIONED"],
  ] as const)("returns ok with the new report status for %s (US-13 AC3)", async (action, status) => {
    fetchMock.mockResolvedValue(json({ data: { id: "rep1", status, action, resolvedById: "admin1" } }));
    expect(await resolveReportRequest("rep1", action)).toEqual({ ok: true, status });
  });

  it("encodes the report id in the URL (security)", async () => {
    fetchMock.mockResolvedValue(json({ data: { id: "x", status: "DISMISSED" } }));
    await resolveReportRequest("a/b?c", "DISMISS");
    expect(lastCall().url).toBe(`/api/v1/admin/reports/${encodeURIComponent("a/b?c")}`);
  });

  it("returns the HTTP status and error code for a non-2xx answer (US-13 AC3)", async () => {
    fetchMock.mockResolvedValue(json({ error: { code: "INVALID_STATE", message: "Already resolved." } }, 409));
    expect(await resolveReportRequest("rep1", "DISMISS")).toEqual({ ok: false, status: 409, code: "INVALID_STATE" });
  });

  it("returns a failure (not a throw) when the error body is not the standard shape (US-13 AC3)", async () => {
    fetchMock.mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));
    const result = await resolveReportRequest("rep1", "DISMISS");
    expect(result).toMatchObject({ ok: false, status: 502 });
  });

  it("returns NETWORK_ERROR with status 0 when fetch rejects and never throws (US-13 AC3)", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(resolveReportRequest("rep1", "REMOVE_ACTIVITY")).resolves.toEqual({
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
    });
  });
});
