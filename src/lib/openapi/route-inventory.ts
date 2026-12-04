import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

export type ApiRoute = { path: string; methods: string[]; source: string };

const HANDLER = /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g;

// "[id]" -> "{id}", "[...slug]" -> "{slug}"; route groups like "(admin)" aren't part of the URL.
function toSegment(folder: string): string | null {
  if (/^\(.+\)$/.test(folder)) return null;
  const dynamic = /^\[(?:\.\.\.)?(\w+)\]$/.exec(folder);
  return dynamic ? `{${dynamic[1]}}` : folder;
}

function findRouteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return findRouteFiles(full);
    return entry.name === "route.ts" ? [full] : [];
  });
}

// Reads the route handlers from the file system, the same way Next does, so the OpenAPI coverage
// test (#18) checks the routes that really exist rather than a hand-kept list.
export function listApiRoutes(dir: string, basePath = "/api/v1"): ApiRoute[] {
  return findRouteFiles(dir)
    .map((file) => {
      const segments = path
        .relative(dir, path.dirname(file))
        .split(path.sep)
        .filter(Boolean)
        .map(toSegment)
        .filter((segment): segment is string => segment !== null);
      const source = readFileSync(file, "utf8");
      const methods = [...source.matchAll(HANDLER)].map((match) => (match[1] ?? "").toLowerCase());
      return { path: [basePath, ...segments].join("/"), methods: [...new Set(methods)].sort(), source };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}
