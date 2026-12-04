// Per-user, in-memory limits (see lib/auth/rate-limit.ts), applied right after requireUser() and
// before any body is read. They slow a scripted session down; they are not a durable cap.
const TEN_MINUTES = 10 * 60 * 1000;
export const PROFILE_UPDATE_RATE_LIMIT = { limit: 30, windowMs: TEN_MINUTES };
export const PROFILE_READ_RATE_LIMIT = { limit: 120, windowMs: TEN_MINUTES };
export const PROFILE_VIEW_RATE_LIMIT = { limit: 120, windowMs: TEN_MINUTES };

// The largest valid profile (60 + 60 + 5 × 24 characters, every one JSON \u-escaped) is about
// 1.6 KB, so 4 KB leaves room without allowing large bodies.
export const PROFILE_MAX_BODY_BYTES = 4096;

// Profiles are personal data: never cache a response anywhere, errors included.
export function withNoStore(response: Response): Response {
  response.headers.set("Cache-Control", "no-store");
  return response;
}
