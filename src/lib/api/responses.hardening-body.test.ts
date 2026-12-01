// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { errorResponse } from "@/lib/api/responses";

const GENERIC = "Something went wrong. Try again.";

describe("errorResponse for server-side HttpErrors (#19 error leak)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns 500 INTERNAL_ERROR with the generic message for an HttpError 500 (#19 error leak)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new HttpError(500, "DB_DOWN", "connection to postgres://user:pw@db.internal failed", {
      password: ["hunter2"],
    });
    const response = errorResponse(error);
    expect(response.status).toBe(500);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ error: { code: "INTERNAL_ERROR", message: GENERIC } });
    for (const leak of ["DB_DOWN", "postgres://", "pw@db.internal", "hunter2", "fields"]) {
      expect(text).not.toContain(leak);
    }
  });

  it("does not leak a custom code from an HttpError subclass that carries internal text (#19 error leak)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    class InternalError extends HttpError {
      constructor() {
        super(500, "P2002 unique constraint on users.email=ada@northeastern.edu", "stack: at secret.ts:1");
        this.name = "InternalError";
      }
    }
    const response = errorResponse(new InternalError());
    expect(response.status).toBe(500);
    const text = await response.text();
    expect(JSON.parse(text).error).toEqual({ code: "INTERNAL_ERROR", message: GENERIC });
    expect(text).not.toContain("ada@northeastern.edu");
    expect(text).not.toContain("secret.ts");
  });

  it("logs only the error name and code for an HttpError 500, never the message or fields (#19 error log)", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    errorResponse(
      new HttpError(500, "DB_DOWN", "connection to postgres://user:pw@db.internal failed", { password: ["hunter2"] }),
    );
    expect(spy).toHaveBeenCalled();
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain("HttpError");
    expect(logged).not.toContain("postgres://");
    expect(logged).not.toContain("hunter2");
    expect(logged).not.toContain("failed");
    expect(logged).not.toContain("secret.ts");
    expect(logged).not.toMatch(/at .*\(/); // no stack frames
  });

  it("leaves 4xx HttpErrors unchanged: status, code, message and fields (#19 error 4xx)", async () => {
    const response = errorResponse(new HttpError(400, "VALIDATION_ERROR", "Check the title.", { title: ["Too long."] }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Check the title.", fields: { title: ["Too long."] } },
    });
    const conflict = errorResponse(new HttpError(409, "ACTIVITY_FULL", "This activity is full."));
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ error: { code: "ACTIVITY_FULL", message: "This activity is full." } });
  });
});
