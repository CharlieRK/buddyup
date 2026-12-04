import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";

const WINDOW_MS = 15 * 60 * 1000;

// Per IP + email: slows down guessing one account from one place.
export const LOGIN_ATTEMPT_LIMIT = { limit: 5, windowMs: WINDOW_MS };
// Per IP: slows down trying many accounts from one place.
export const LOGIN_IP_LIMIT = { limit: 20, windowMs: WINDOW_MS };

// There is deliberately NO email-only bucket: it would let anyone lock a victim out by sending
// bad passwords for their address from anywhere.
//
// Same limitations as rate-limit.ts: counters live in one server instance and the client IP is
// the first x-forwarded-for value, which is only trustworthy behind a proxy that overwrites it.

// Next and Auth.js may route several spellings to the credentials action (trailing or repeated
// slashes, upper case, percent-encoding, even double encoding), so the path is decoded and
// normalized before matching. An undecodable path counts as a credentials attempt (fail closed).
function decodeRepeatedly(value: string): string | null {
  let current = value;
  for (let i = 0; i < 3; i += 1) {
    let next: string;
    try {
      next = decodeURIComponent(current);
    } catch {
      return null;
    }
    if (next === current) break;
    current = next;
  }
  return current;
}

// True for POSTs that can check a password: /api/auth/callback/<provider> and
// /api/auth/signin/<provider>. Sign-out, session and csrf are never throttled.
export function isThrottledAuthPath(pathname: string): boolean {
  const decoded = decodeRepeatedly(pathname);
  if (decoded === null) return true;
  const normalized = decoded.toLowerCase().replace(/\/{2,}/g, "/").replace(/\/+$/, "");
  return /^\/api\/auth\/(?:callback|signin)\/[^/]+$/.test(normalized);
}

async function readEmail(request: Request): Promise<string> {
  try {
    const value = (await request.clone().formData()).get("email");
    // Capped so a huge value can't bloat the in-memory key space.
    return typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";
  } catch {
    return "";
  }
}

// Runs before Auth.js sees a credentials sign-in. Every attempt counts, successful or not.
// Returns null when the attempt may proceed, or a 429 that the next-auth client understands:
// signIn(..., { redirect: false }) reads `error` and `code` from the query string of `url`
// (see node_modules/next-auth/react.js), so a blocked login surfaces as code "rate_limited".
export async function limitLoginAttempt(request: Request): Promise<Response | null> {
  const ip = getClientIp(request);
  const email = await readEmail(request);

  const byIp = checkRateLimit(`login-ip:${ip}`, LOGIN_IP_LIMIT);
  const byCredential = checkRateLimit(`login:${ip}:${email}`, LOGIN_ATTEMPT_LIMIT);
  if (byIp.allowed && byCredential.allowed) return null;

  const retryAfterSeconds = Math.max(
    byIp.allowed ? 0 : byIp.retryAfterSeconds,
    byCredential.allowed ? 0 : byCredential.retryAfterSeconds,
  );
  const url = new URL("/api/auth/error?error=CredentialsSignin&code=rate_limited", request.url);
  return Response.json(
    { url: url.toString() },
    { status: 429, headers: { "Retry-After": String(Math.max(1, retryAfterSeconds)) } },
  );
}
