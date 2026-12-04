// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isSerializationFailure } from "@/lib/services/serializable";

// Review of PR #38 (#11): on Postgres 16 + Prisma 7.10.1 + @prisma/adapter-pg a Serializable
// conflict does not arrive as Prisma P2034. It arrives as a DriverAdapterError with no `code` and
// the Postgres details in `cause`. Both shapes must count as a retryable serialization failure.
const PG_SERIALIZATION_MESSAGE = "could not serialize access due to read/write dependencies among transactions";

function adapterError(cause: unknown): Error {
  return Object.assign(new Error("TransactionWriteConflict"), { name: "DriverAdapterError", cause });
}

describe("isSerializationFailure: retryable conflicts", () => {
  it("recognises Prisma's P2034 write conflict (US-08 security, #11 review)", () => {
    expect(isSerializationFailure(Object.assign(new Error("write conflict"), { code: "P2034" }))).toBe(true);
    expect(isSerializationFailure({ code: "P2034" })).toBe(true);
  });

  it("recognises the pg adapter's TransactionWriteConflict (US-08 security, #11 review)", () => {
    const error = adapterError({
      kind: "TransactionWriteConflict",
      originalCode: "40001",
      originalMessage: PG_SERIALIZATION_MESSAGE,
    });
    expect(error).not.toHaveProperty("code");
    expect(isSerializationFailure(error)).toBe(true);
  });

  it("recognises an adapter cause with only kind TransactionWriteConflict (US-08 security, #11 review)", () => {
    expect(isSerializationFailure(adapterError({ kind: "TransactionWriteConflict" }))).toBe(true);
  });

  it("recognises an adapter cause with only Postgres SQLSTATE 40001 (US-08 security, #11 review)", () => {
    expect(isSerializationFailure(adapterError({ originalCode: "40001" }))).toBe(true);
  });
});

describe("isSerializationFailure: unrelated errors are not retried", () => {
  it.each<[string, unknown]>([
    ["a plain Error", new Error("db down")],
    ["Prisma P2002 unique constraint", Object.assign(new Error("unique"), { code: "P2002" })],
    ["Prisma P2025 record not found", Object.assign(new Error("not found"), { code: "P2025" })],
    [
      "an adapter UniqueConstraintViolation (23505)",
      Object.assign(new Error("UniqueConstraintViolation"), {
        name: "DriverAdapterError",
        cause: { kind: "UniqueConstraintViolation", originalCode: "23505" },
      }),
    ],
    ["an Error whose message is TransactionWriteConflict but has no cause", new Error("TransactionWriteConflict")],
    ["a top-level originalCode 40001 without a cause wrapper", { originalCode: "40001" }],
  ])("returns false for %s (US-08 security, #11 review)", (_label, error) => {
    expect(isSerializationFailure(error)).toBe(false);
  });
});

describe("isSerializationFailure: malformed input", () => {
  it.each<[string, unknown]>([
    ["undefined", undefined],
    ["null", null],
    ['the string "P2034"', "P2034"],
    ["a number", 40001],
    ["a null cause", { cause: null }],
    ["a string cause", { cause: "TransactionWriteConflict" }],
    ["a numeric cause", { cause: 40001 }],
    ["a cause with wrongly typed kind and numeric originalCode", { cause: { kind: 123, originalCode: 40001 } }],
    ["an empty cause", { cause: {} }],
    ["a numeric code", { code: 2034 }],
  ])("returns false without throwing for %s (US-08 security, #11 review)", (_label, error) => {
    expect(() => isSerializationFailure(error)).not.toThrow();
    expect(isSerializationFailure(error)).toBe(false);
  });
});
