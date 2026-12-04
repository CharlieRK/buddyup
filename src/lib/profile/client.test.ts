import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveProfile } from "@/lib/profile/client";

const fetchMock = vi.fn<typeof fetch>();

const PROFILE = {
  id: "u1",
  name: "Ada Lovelace",
  email: "ada@northeastern.edu",
  major: "Mathematics",
  gradYear: 2027,
  interests: ["Chess"],
};
const INPUT = { name: "Ada Lovelace", major: "Mathematics", gradYear: 2027, interests: ["Chess"] };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe("saveProfile", () => {
  it("PATCHes the profile as JSON to /api/v1/users/me and returns the saved profile (US-03 AC2)", async () => {
    fetchMock.mockResolvedValue(json({ data: PROFILE }));
    const result = await saveProfile(INPUT);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/users/me");
    expect(init?.method).toBe("PATCH");
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toEqual(INPUT);
    expect(result).toEqual({ ok: true, profile: PROFILE });
  });

  it("returns the status, code and field errors for a 400 (US-03 AC1)", async () => {
    const fields = { name: ["Add your name."] };
    fetchMock.mockResolvedValue(json({ error: { code: "VALIDATION_ERROR", message: "Check.", fields } }, 400));
    expect(await saveProfile(INPUT)).toEqual({ ok: false, status: 400, code: "VALIDATION_ERROR", fields });
  });

  it("returns the status and code for another error (US-03 AC2)", async () => {
    fetchMock.mockResolvedValue(json({ error: { code: "RATE_LIMITED", message: "Too many." } }, 429));
    expect(await saveProfile(INPUT)).toEqual({ ok: false, status: 429, code: "RATE_LIMITED" });
  });

  it("returns NETWORK_ERROR with status 0 when fetch rejects and never throws (US-03 AC2)", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(saveProfile(INPUT)).resolves.toEqual({ ok: false, status: 0, code: "NETWORK_ERROR" });
  });
});
