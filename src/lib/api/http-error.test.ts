import { describe, expect, it } from "vitest";
import { HttpError } from "@/lib/api/http-error";

describe("HttpError", () => {
  it("carries status, code, message and optional field errors", () => {
    const error = new HttpError(409, "EMAIL_TAKEN", "Taken", { email: ["Already used."] });
    expect(error.status).toBe(409);
    expect(error.code).toBe("EMAIL_TAKEN");
    expect(error.message).toBe("Taken");
    expect(error.fields).toEqual({ email: ["Already used."] });
  });

  it("is an Error and leaves fields undefined when not given", () => {
    const error = new HttpError(401, "UNAUTHENTICATED", "Sign in first.");
    expect(error).toBeInstanceOf(Error);
    expect(error.fields).toBeUndefined();
  });
});
