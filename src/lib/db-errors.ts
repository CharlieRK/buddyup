// Prisma error codes the store bindings act on. Matching the structured `code` keeps the callers
// free of the generated error classes:
// - P2002: unique constraint violated (the services answer 409)
// - P2025: an update with a status filter matched no row (compare-and-set lost; the binding
//   returns null or false)
export function isPrismaCode(error: unknown, code: "P2002" | "P2025"): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

// Explicit limits for interactive transactions, so a stuck transaction can't hold a pooled
// connection for Prisma's default 5s wait and 5s run.
export const TRANSACTION_LIMITS = { maxWait: 5_000, timeout: 10_000 } as const;
