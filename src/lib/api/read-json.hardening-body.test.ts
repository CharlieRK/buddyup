// @vitest-environment node
import { describe, expect, it } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { padToBytes } from "@/lib/api/body-spy.testing";
import { readJsonBody } from "@/lib/api/read-json";

const MESSAGE = "Send JSON.";
const TOO_LARGE = "The request is too large.";

// A stream that only produces a chunk when the consumer asks for one (highWaterMark 0), so the
// counters show exactly how much was read.
function chunkedStream(chunks: Uint8Array[]) {
  const state = { pulled: 0, cancelled: false };
  let index = 0;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        const chunk = chunks[index];
        if (chunk === undefined) {
          controller.close();
          return;
        }
        index += 1;
        state.pulled += 1;
        controller.enqueue(chunk);
      },
      cancel() {
        state.cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, state };
}

function streamRequest(stream: ReadableStream<Uint8Array>, headers: Record<string, string> = {}) {
  return new Request("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: stream,
    duplex: "half",
  } as RequestInit);
}

const encode = (text: string) => new TextEncoder().encode(text);

function split(bytes: Uint8Array, size: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += size) out.push(bytes.slice(i, i + size));
  return out;
}

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("readJsonBody streaming cap (#19 body cap)", () => {
  it("stops reading an oversized stream at the limit and cancels it (#19 body cap)", async () => {
    const chunks = Array.from({ length: 50 }, () => encode("x".repeat(10)));
    const { stream, state } = chunkedStream(chunks);
    const error = await failure(readJsonBody(streamRequest(stream), { maxBytes: 35, message: MESSAGE }));
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 400, code: "VALIDATION_ERROR", message: TOO_LARGE });
    // 4 chunks (40 bytes) is the first total over 35; nothing after that may be pulled.
    expect(state.pulled).toBeLessThanOrEqual(4);
    expect(state.cancelled).toBe(true);
  });

  it("rejects an oversized body with 400, not 413 (#19 body cap)", async () => {
    const { stream } = chunkedStream([encode("x".repeat(100))]);
    const error = await failure(readJsonBody(streamRequest(stream), { maxBytes: 10, message: MESSAGE }));
    expect(error).toMatchObject({ status: 400 });
    expect((error as HttpError).status).not.toBe(413);
  });

  it("accepts a body of exactly maxBytes bytes (#19 body boundary)", async () => {
    const text = padToBytes('{"a":1}', 64);
    const { stream } = chunkedStream(split(encode(text), 7));
    expect(await readJsonBody(streamRequest(stream), { maxBytes: 64, message: MESSAGE })).toEqual({ a: 1 });
  });

  it("rejects a body of maxBytes + 1 bytes (#19 body boundary)", async () => {
    const text = padToBytes('{"a":1}', 65);
    const { stream } = chunkedStream(split(encode(text), 7));
    const error = await failure(readJsonBody(streamRequest(stream), { maxBytes: 64, message: MESSAGE }));
    expect(error).toMatchObject({ status: 400, code: "VALIDATION_ERROR", message: TOO_LARGE });
  });

  it("counts bytes, not characters, for multibyte text split across chunks (#19 multibyte)", async () => {
    const text = '{"t":"é€😀"}';
    const bytes = encode(text);
    expect(bytes.length).toBeGreaterThan(text.length);
    const exact = chunkedStream(split(bytes, 1));
    expect(await readJsonBody(streamRequest(exact.stream), { maxBytes: bytes.length, message: MESSAGE })).toEqual({
      t: "é€😀",
    });
    const under = chunkedStream(split(bytes, 1));
    const error = await failure(readJsonBody(streamRequest(under.stream), { maxBytes: bytes.length - 1, message: MESSAGE }));
    expect(error).toMatchObject({ status: 400, message: TOO_LARGE });
  });

  it("decodes multibyte characters split mid-sequence into the right string (#19 multibyte)", async () => {
    const bytes = encode('{"t":"€€€"}');
    const { stream } = chunkedStream(split(bytes, 2));
    expect(await readJsonBody(streamRequest(stream), { maxBytes: 1024, message: MESSAGE })).toEqual({ t: "€€€" });
  });

  it("still rejects when Content-Length is misleadingly small, stopping at the limit (#19 content-length lie)", async () => {
    const chunks = Array.from({ length: 50 }, () => encode("x".repeat(10)));
    const { stream, state } = chunkedStream(chunks);
    const error = await failure(
      readJsonBody(streamRequest(stream, { "content-length": "5" }), { maxBytes: 35, message: MESSAGE }),
    );
    expect(error).toMatchObject({ status: 400, message: TOO_LARGE });
    expect(state.pulled).toBeLessThanOrEqual(4);
    expect(state.cancelled).toBe(true);
  });

  it("handles a chunked stream with no Content-Length (#19 chunked)", async () => {
    const { stream } = chunkedStream(split(encode('{"ok":true}'), 3));
    expect(await readJsonBody(streamRequest(stream), { maxBytes: 64, message: MESSAGE })).toEqual({ ok: true });
  });

  it("rejects a declared Content-Length over the limit before the stream is touched (#19 content-length pre-check)", async () => {
    const { stream, state } = chunkedStream([encode("{}")]);
    const request = streamRequest(stream, { "content-length": "5000" });
    const error = await failure(readJsonBody(request, { maxBytes: 100, message: MESSAGE }));
    expect(error).toMatchObject({ status: 400, message: TOO_LARGE });
    expect(state.pulled).toBe(0);
    expect(state.cancelled).toBe(false);
    expect(request.bodyUsed).toBe(false);
    expect(stream.locked).toBe(false);
  });

  it("answers 400 with the caller's message for malformed JSON (#19 malformed)", async () => {
    const { stream } = chunkedStream([encode("{nope")]);
    const error = await failure(readJsonBody(streamRequest(stream), { maxBytes: 64, message: MESSAGE }));
    expect(error).toMatchObject({ status: 400, code: "VALIDATION_ERROR", message: MESSAGE });
  });

  it("answers 400 with the caller's message for an empty body (#19 empty)", async () => {
    const { stream } = chunkedStream([]);
    const error = await failure(readJsonBody(streamRequest(stream), { maxBytes: 64, message: MESSAGE }));
    expect(error).toMatchObject({ status: 400, code: "VALIDATION_ERROR", message: MESSAGE });
  });

  it("answers 400 for a request with a null body (#19 null body)", async () => {
    const request = new Request("http://localhost/x", { method: "GET", headers: { "content-type": "application/json" } });
    expect(request.body).toBeNull();
    const error = await failure(readJsonBody(request, { maxBytes: 64, message: MESSAGE }));
    expect(error).toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });

  it.each([["text/plain"], ["application/json-evil"], [null]])(
    "rejects content type %s with the caller's message and leaves the body untouched (#19 content type)",
    async (contentType) => {
      const { stream, state } = chunkedStream([encode("{}")]);
      const request = new Request("http://localhost/x", {
        method: "POST",
        headers: contentType === null ? {} : { "content-type": contentType },
        body: stream,
        duplex: "half",
      } as RequestInit);
      // A stream body gets no default content type, so null really means "missing".
      const error = await failure(readJsonBody(request, { maxBytes: 64, message: MESSAGE }));
      expect(error).toMatchObject({ status: 400, code: "VALIDATION_ERROR", message: MESSAGE });
      expect(state.pulled).toBe(0);
      expect(stream.locked).toBe(false);
    },
  );

  it("accepts application/json; charset=utf-8 (#19 content type)", async () => {
    const { stream } = chunkedStream([encode('{"a":1}')]);
    const request = streamRequest(stream, { "content-type": "application/json; charset=utf-8" });
    expect(await readJsonBody(request, { maxBytes: 64, message: MESSAGE })).toEqual({ a: 1 });
  });
});
