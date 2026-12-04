// Abuse limit for POST /api/v1/reports: 10 per 10 minutes per signed-in user, applied after
// authentication and before the body is read (failed validations count too).
//
// LIMITATION: the counter is in memory (lib/auth/rate-limit.ts), so it is per server instance. On
// serverless hosting the effective limit is higher and resets on cold start.
// The database unique index (reporterId, targetType, targetId) only stops a second report against
// the SAME target. It is not a global submission cap: a user can still file many reports against
// many different targets, and only this throttle slows that down.
export const REPORT_RATE_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 };
