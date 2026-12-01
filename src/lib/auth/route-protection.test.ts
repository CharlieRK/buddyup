// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isPublicPath, loginRedirectUrl, safeCallbackUrl } from "@/lib/auth/route-protection";

describe("isPublicPath", () => {
  it.each(["/", "/login", "/login/", "/signup", "/signup/", "/api/auth/session", "/api/v1/activities", "/api/"])(
    "treats %s as public (US-02 AC4)",
    (path) => {
      expect(isPublicPath(path)).toBe(true);
    },
  );

  it.each([
    "/explore",
    "/admin",
    "/me/activities",
    "/profile",
    "/activities/1/requests",
    "/login/extra",
    "/loginx",
    "/signupx",
    "/api",
    "/apis/x",
  ])("treats %s as protected (US-02 AC4)", (path) => {
    expect(isPublicPath(path)).toBe(false);
  });
});

describe("safeCallbackUrl", () => {
  it.each([
    ["null", null],
    ["undefined", undefined],
    ["an empty string", ""],
    ["an absolute https URL", "https://evil.com"],
    ["an absolute http URL with a path", "http://evil.com/x"],
    ["a protocol-relative URL", "//evil.com"],
    ["three slashes", "///evil.com"],
    ["a slash and a backslash", "/\\evil.com"],
    ["two backslashes", "\\\\evil.com"],
    ["an encoded backslash", "/%5Cevil.com"],
    ["encoded slashes after a slash", "/%2F%2Fevil.com"],
    ["encoded slashes", "%2F%2Fevil.com"],
    ["an encoded tab", "/%09/evil.com"],
    ["a literal tab", "/\t/evil.com"],
    ["a literal newline", "/\n/evil.com"],
    ["a leading space", " //evil.com"],
    ["a javascript: URL", "javascript:alert(1)"],
    ["a data: URL", "data:text/html,x"],
    ["a mailto: URL", "mailto:a@b.c"],
    ["the login page", "/login"],
    ["the login page with a callback", "/login?callbackUrl=%2Fexplore"],
    ["the signup page", "/signup"],
    ["the sign-out endpoint", "/api/auth/signout"],
    ["an API route", "/api/v1/anything"],
  ])("falls back to /explore for %s (security)", (_name, value) => {
    expect(safeCallbackUrl(value)).toBe("/explore");
  });

  it("uses the given fallback (security)", () => {
    expect(safeCallbackUrl("//evil.com", "/profile")).toBe("/profile");
  });

  it.each(["/explore", "/activities/abc123", "/activities/abc123?tab=members", "/me/activities"])(
    "keeps the same-site path %s unchanged (US-02 AC1)",
    (path) => {
      expect(safeCallbackUrl(path)).toBe(path);
    },
  );
});

describe("loginRedirectUrl", () => {
  it("builds an absolute /login URL on the same origin with the original path as callbackUrl (US-02 AC4)", () => {
    const url = loginRedirectUrl("http://localhost:3000/explore");
    expect(url.origin).toBe("http://localhost:3000");
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("callbackUrl")).toBe("/explore");
  });

  it("keeps the query string in callbackUrl (US-02 AC4)", () => {
    const url = loginRedirectUrl(new URL("http://localhost:3000/activities/1?x=2"));
    expect(url.searchParams.get("callbackUrl")).toBe("/activities/1?x=2");
  });

  it.each(["/login", "/signup", "/"])("omits callbackUrl when the path is %s (security)", (path) => {
    const url = loginRedirectUrl(`http://localhost:3000${path}`);
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.has("callbackUrl")).toBe(false);
  });
});
