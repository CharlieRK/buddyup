import { HttpError } from "@/lib/api/http-error";

// Reads a small JSON body with a hard size cap: Content-Length is checked before anything is read,
// and the text length is checked again for bodies sent without it.
export async function readJsonBody(
  request: Request,
  { maxBytes, message }: { maxBytes: number; message: string },
): Promise<unknown> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") throw new HttpError(400, "VALIDATION_ERROR", message);

  const tooLarge = () => new HttpError(400, "VALIDATION_ERROR", "The request is too large.");
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) throw tooLarge();

  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) throw tooLarge();
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "VALIDATION_ERROR", message);
  }
}
