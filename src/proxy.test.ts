// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

// Proxy protection is OPTIMISTIC only: it checks that a session exists, not that the user is
// still active or an admin. The real check happens in pages (requirePageUser) and API handlers.
// With this mock the default export IS the callback passed to auth().
vi.mock("@/auth", () => ({ auth: (callback: unknown) => callback }));

import proxy, { config } from "@/proxy";

type ProxyRequest = { auth: unknown; nextUrl: URL };
type ProxyFn = (req: ProxyRequest) => Response | undefined | void;

const run = proxy as unknown as ProxyFn;

function request(path: string, signedIn: boolean): ProxyRequest {
  return {
    auth: signedIn ? { user: { id: "u1" } } : null,
    nextUrl: new URL(`http://localhost:3000${path}`),
  };
}

describe("proxy (optimistic route protection)", () => {
  it("redirects a signed-out request for a protected page to login with a callbackUrl (US-02 AC4)", () => {
    const response = run(request("/explore", false));
    expect(response).toBeInstanceOf(Response);
    expect(response?.status).toBe(307);
    expect(response?.headers.get("location")).toBe("http://localhost:3000/login?callbackUrl=%2Fexplore");
  });

  it("keeps the query string in the callbackUrl (US-02 AC4)", () => {
    const response = run(request("/activities/1?x=2", false));
    expect(response?.headers.get("location")).toBe(
      "http://localhost:3000/login?callbackUrl=%2Factivities%2F1%3Fx%3D2",
    );
  });

  it.each(["/", "/login", "/signup", "/api/v1/activities"])(
    "lets a signed-out request for the public path %s continue (US-02 AC4)",
    (path) => {
      expect(run(request(path, false))).toBeUndefined();
    },
  );

  it("lets a signed-in request continue (US-02 AC1)", () => {
    expect(run(request("/explore", true))).toBeUndefined();
  });
});

describe("proxy matcher", () => {
  it("is a non-empty array of strings (US-02 AC4)", () => {
    expect(Array.isArray(config.matcher)).toBe(true);
    expect(config.matcher.length).toBeGreaterThan(0);
    for (const pattern of config.matcher) expect(typeof pattern).toBe("string");
  });

  it("names the api, static, image and favicon exclusions (US-02 AC4)", () => {
    const text = config.matcher.join("|");
    for (const part of ["api", "_next/static", "_next/image", "favicon.ico"]) {
      expect(text).toContain(part);
    }
  });

  it.each(["/api/auth/session", "/api/v1/activities", "/_next/static/chunks/a.js", "/_next/image", "/favicon.ico"])(
    "does not run for %s (US-02 AC4)",
    (path) => {
      const matches = config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path));
      expect(matches).toBe(false);
    },
  );

  it("runs for a protected page (US-02 AC4)", () => {
    const matches = config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test("/explore"));
    expect(matches).toBe(true);
  });
});
