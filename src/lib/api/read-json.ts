import { HttpError } from "@/lib/api/http-error";

const tooLarge = () => new HttpError(400, "VALIDATION_ERROR", "The request is too large.");

// Reads the body chunk by chunk and stops as soon as the running byte total passes the cap, so an
// oversized (or chunked, or Content-Length-lying) body is never buffered in full.
async function readCapped(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw tooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

// Reads a small JSON body with a hard size cap. Order: Content-Type, then the Content-Length
// pre-check (before the stream is touched), then the streamed byte count, then JSON.parse.
export async function readJsonBody(
  request: Request,
  { maxBytes, message }: { maxBytes: number; message: string },
): Promise<unknown> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") throw new HttpError(400, "VALIDATION_ERROR", message);

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) throw tooLarge();

  if (!request.body) throw new HttpError(400, "VALIDATION_ERROR", message);
  const bytes = await readCapped(request.body, maxBytes);
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new HttpError(400, "VALIDATION_ERROR", message);
  }
}
