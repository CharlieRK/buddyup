// Test-only helpers for the body-hardening tests (#19). Not imported by application code.

const BODY_READERS = ["body", "text", "json", "arrayBuffer", "blob", "formData", "bytes", "clone"];

// Wraps a Request and records every access to anything that could read or lock the body.
export function spyOnBody(request: Request): { request: Request; reads: string[] } {
  const reads: string[] = [];
  const proxy = new Proxy(request, {
    get(target, prop) {
      if (typeof prop === "string" && BODY_READERS.includes(prop)) reads.push(prop);
      const value: unknown = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { request: proxy, reads };
}

// Pads valid JSON with trailing spaces so the body is exactly `bytes` long and still schema-valid.
export function padToBytes(json: string, bytes: number): string {
  const size = new TextEncoder().encode(json).length;
  if (size > bytes) throw new Error(`json is already ${size} bytes`);
  return json + " ".repeat(bytes - size);
}

// Escapes every UTF-16 unit as \uXXXX (6 bytes per character), the worst case for a JSON body.
export function escapeAll(value: string): string {
  return Array.from(value, (ch) => {
    const code = ch.charCodeAt(0);
    return `\\u${code.toString(16).padStart(4, "0")}`;
  }).join("");
}

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}
