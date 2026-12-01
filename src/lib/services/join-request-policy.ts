// Abuse limits for join requests (security review of #10).
//
// RATE LIMIT POLICY: per signed-in user (never per IP, so one user cannot lock out another).
//   - POST /activities/:id/requests: 10 per 10 minutes
//   - PATCH /requests/:id (withdraw, later approve/decline): 30 per 10 minutes
// Requests that fail validation count too. The counters are in memory (lib/auth/rate-limit.ts):
// they are per server instance, so on serverless hosting the effective limit is higher and resets
// on cold start. The pending cap below is the durable control; it lives in the database.
export const JOIN_RATE_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 };
export const WITHDRAW_RATE_LIMIT = { limit: 30, windowMs: 10 * 60 * 1000 };

// A user may have at most this many PENDING requests at once (checked inside the same Serializable
// transaction as the insert or reopen, so two simultaneous requests cannot both take the last slot).
export const MAX_PENDING_REQUESTS = 20;

// Serializable transactions can fail with Prisma P2034 when they conflict; they are retried this
// many times in total before the caller gets 409 CONCURRENT_UPDATE.
export const MAX_SERIALIZATION_ATTEMPTS = 3;

// Ids are cuid-like. Anything else is a 404 without touching the database.
export function isValidResourceId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

export function isJsonContentType(request: Request): boolean {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  return type === "application/json";
}
