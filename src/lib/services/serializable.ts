// Shared by every service that runs Serializable transactions with bounded retry (join requests,
// admin moderation), so all of them recognise a conflict the same way.
//
// Prisma's own query engine reports a Postgres serialization failure as P2034. With
// @prisma/adapter-pg (lib/db.ts) the same Postgres error (SQLSTATE 40001) arrives as a
// DriverAdapterError with no `code`, whose `cause` is
// { kind: "TransactionWriteConflict", originalCode: "40001", ... } (seen on Postgres 16 with
// Prisma 7.10.1 in the #38 review). Only the structured fields are read, never the message text.
export function isSerializationFailure(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "P2034") return true;
  if (!("cause" in error)) return false;
  const { cause } = error;
  if (typeof cause !== "object" || cause === null) return false;
  if ("kind" in cause && cause.kind === "TransactionWriteConflict") return true;
  return "originalCode" in cause && cause.originalCode === "40001";
}
