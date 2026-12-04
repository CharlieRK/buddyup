// @vitest-environment node
import { describe, expect, it } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { readJsonBody } from "@/lib/api/read-json";

function req(body: string, headers: Record<string, string> = { "content-type": "application/json" }) {
  return new Request("http://localhost/x", { method: "PATCH", headers, body });
}

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("readJsonBody (security)", () => {
  it("returns the parsed JSON for a small JSON body", async () => {
    expect(await readJsonBody(req('{"action":"DISMISS"}'), { maxBytes: 1024, message: "Send JSON." })).toEqual({
      action: "DISMISS",
    });
  });

  it("answers 400 VALIDATION_ERROR for a non-JSON content type", async () => {
    const error = await failure(readJsonBody(req("{}", { "content-type": "text/plain" }), { maxBytes: 1024, message: "Send JSON." }));
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 400, code: "VALIDATION_ERROR", message: "Send JSON." });
  });

  it("answers 400 for malformed JSON", async () => {
    expect(await failure(readJsonBody(req("{nope"), { maxBytes: 1024, message: "Send JSON." }))).toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
  });

  it("answers 400 when Content-Length is over the limit, before reading the body", async () => {
    const request = req("{}", { "content-type": "application/json", "content-length": "5000" });
    expect(await failure(readJsonBody(request, { maxBytes: 1024, message: "Send JSON." }))).toMatchObject({
      status: 400,
      message: "The request is too large.",
    });
    expect(request.bodyUsed).toBe(false);
  });

  it("answers 400 when the body is over the limit even without Content-Length", async () => {
    const big = JSON.stringify({ action: "x".repeat(2000) });
    expect(await failure(readJsonBody(req(big), { maxBytes: 1024, message: "Send JSON." }))).toMatchObject({
      status: 400,
      message: "The request is too large.",
    });
  });
});
