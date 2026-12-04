// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorResponse } from "@/lib/api/responses";

// Security review of #10: errorResponse logged the raw error object. Prisma errors can carry query
// arguments (a participant's message, ids, emails). Only the error name and code may be logged.
describe("errorResponse logging (security)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logs only the error name and a code, never the message, stack or extra fields", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("Invalid `create()` args: message: 'call me at 617-555-0100' postgres://user:pw@host"), {
      name: "PrismaClientKnownRequestError",
      code: "P2002",
      meta: { target: ["email"], value: "ada@northeastern.edu" },
    });
    errorResponse(error);
    expect(spy).toHaveBeenCalled();
    const logged = spy.mock.calls.map((args) => args.map((a) => `${String(a)} ${JSON.stringify(a)}`).join(" ")).join(" ");
    expect(logged).toContain("PrismaClientKnownRequestError");
    expect(logged).toContain("P2002");
    for (const secret of ["617-555-0100", "postgres://", "pw@host", "ada@northeastern.edu", "create()"]) {
      expect(logged).not.toContain(secret);
    }
  });

  it("still logs something for a non-Error throwable without printing it", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    errorResponse("token=abc123");
    expect(spy).toHaveBeenCalled();
    expect(JSON.stringify(spy.mock.calls)).not.toContain("abc123");
  });
});
