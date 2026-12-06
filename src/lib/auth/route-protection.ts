const PUBLIC_PAGES = new Set(["/", "/login", "/signup"]);
const AUTH_PAGES = new Set(["/login", "/signup"]);
// Not a real page: only used to resolve relative callback URLs and compare origins.
const BASE = "http://callback.invalid";

function stripTrailingSlash(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

// Public pages and API routes. API routes are not "unprotected": each handler enforces its own
// authorization with requireUser()/requireAdmin(), because the proxy check below is optimistic.
export function isPublicPath(pathname: string): boolean {
  if (pathname.startsWith("/api/")) return true;
  return PUBLIC_PAGES.has(stripTrailingSlash(pathname));
}

function decodesTo(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function isAuthLoopTarget(pathname: string): boolean {
  const path = stripTrailingSlash(pathname);
  return AUTH_PAGES.has(path) || path === "/api" || path.startsWith("/api/");
}

// A callback URL is attacker-controlled input (it comes from the query string). Only a plain
// same-site path is returned; everything else, including paths that would send the user back to
// the login or sign-up page or into the API, becomes the fallback.
export function safeCallbackUrl(value: string | null | undefined, fallback = "/explore"): string {
  if (!value || !value.startsWith("/")) return fallback;
  // Control characters, whitespace and backslashes are treated as slashes or stripped by some
  // browsers ("/\t/evil.com", "/\\evil.com"), so they are never allowed, raw or encoded.
  const forbidden = /[\u0000- \u007f-\u009f\\]/;
  const decoded = decodesTo(value);
  if (decoded === null || forbidden.test(value) || forbidden.test(decoded)) return fallback;
  if (value.startsWith("//") || decoded.startsWith("//")) return fallback;

  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;

  const path = decodesTo(url.pathname);
  if (path === null || isAuthLoopTarget(url.pathname) || isAuthLoopTarget(path)) return fallback;
  return value;
}

// Where to send a signed-out visitor, remembering the page they asked for when it is safe.
export function loginRedirectUrl(requestUrl: string | URL): URL {
  const url = typeof requestUrl === "string" ? new URL(requestUrl) : requestUrl;
  const login = new URL("/login", url.origin);
  // Nothing to return to after logging in from a public page, and an unsafe path is dropped.
  const target = isPublicPath(url.pathname) ? "" : safeCallbackUrl(`${url.pathname}${url.search}`, "");
  if (target) login.searchParams.set("callbackUrl", target);
  return login;
}
