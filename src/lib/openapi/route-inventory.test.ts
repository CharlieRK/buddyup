// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listApiRoutes } from "@/lib/openapi/route-inventory";

let root = "";

function write(relative: string, content: string) {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "routes-"));
  write("things/route.ts", "export async function GET() {}\nexport async function POST() {}\n");
  write("things/[id]/route.ts", "export const PATCH = handler;\nexport function DELETE() {}\n");
  write("things/[id]/route.test.ts", "export async function GET() {}\n");
  write("things/[id]/helpers.ts", "export async function GET() {}\n");
  write("empty/route.ts", "// no handlers yet\n");
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("listApiRoutes", () => {
  it("maps route files to OpenAPI paths with their exported methods (#18 AC4)", () => {
    const routes = listApiRoutes(root).map(({ path: p, methods }) => ({ path: p, methods }));
    expect(routes).toEqual([
      { path: "/api/v1/empty", methods: [] },
      { path: "/api/v1/things", methods: ["get", "post"] },
      { path: "/api/v1/things/{id}", methods: ["delete", "patch"] },
    ]);
  });

  it("ignores tests and other files next to a route (#18 AC4)", () => {
    expect(listApiRoutes(root)).toHaveLength(3);
  });

  it("keeps each route's source, so checks can see what the handler calls (#18 AC3)", () => {
    const things = listApiRoutes(root).find((route) => route.path === "/api/v1/things");
    expect(things?.source).toContain("export async function POST");
  });

  it("uses the base path it is given", () => {
    expect(listApiRoutes(root, "/api/v2")[0]?.path).toBe("/api/v2/empty");
  });
});
