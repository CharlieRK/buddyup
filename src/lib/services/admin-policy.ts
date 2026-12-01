// Abuse limit for every /api/v1/admin endpoint: per admin id (key `admin:<id>`), applied after
// requireAdmin() and before the body is read. In memory, so per server instance (see
// lib/auth/rate-limit.ts); it slows a stolen admin session down, it is not a durable cap.
export const ADMIN_RATE_LIMIT = { limit: 120, windowMs: 10 * 60 * 1000 };
