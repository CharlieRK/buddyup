// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { HttpError } from "@/lib/api/http-error";
import { created, errorResponse, ok } from "@/lib/api/responses";

describe("ok / created", () => {
  it("ok returns 200 with { data }", async () => {
    const response = ok({ id: "1" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: "1" } });
  });

  it("created returns 201 with { data }", async () => {
    const response = created({ id: "2" });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: { id: "2" } });
  });
});

describe("errorResponse", () => {
  afterEach(() => vi.restoreAllMocks());

  it("maps an HttpError to its status and error body", async () => {
    const response = errorResponse(new HttpError(403, "FORBIDDEN", "Not allowed."));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: { code: "FORBIDDEN", message: "Not allowed." } });
  });

  it("includes field errors from an HttpError", async () => {
    const response = errorResponse(
      new HttpError(409, "EMAIL_TAKEN", "Taken", { email: ["Already used."] }),
    );
    const body = await response.json();
    expect(response.status).toBe(409);
    expect(body.error.fields).toEqual({ email: ["Already used."] });
  });

  it("maps a ZodError to 400 VALIDATION_ERROR with flattened field errors", async () => {
    const result = z.object({ title: z.string().min(3) }).safeParse({ title: "a" });
    if (result.success) throw new Error("expected validation to fail");
    const response = errorResponse(result.error);
    const body = await response.json();
    expect(response.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields.title).toHaveLength(1);
  });

  it("maps unknown errors to 500 INTERNAL_ERROR without leaking details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = errorResponse(new Error("connection string postgres://secret@host"));
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("postgres");
  });

  it("logs unknown errors server-side", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    errorResponse(new Error("boom"));
    expect(spy).toHaveBeenCalled();
  });

  it("handles non-Error throwables as 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = errorResponse("just a string");
    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("INTERNAL_ERROR");
  });
});
