// @vitest-environment node
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createActivitySchema } from "@/lib/validation/activity";
import { signupSchema } from "@/lib/validation/auth";
import { updateJoinRequestSchema } from "@/lib/validation/join-requests";
import { listApiRoutes } from "@/lib/openapi/route-inventory";
import { jsonBodySchema, openApiSpec, type HttpMethod, type Operation } from "@/lib/openapi/spec";

const METHODS: HttpMethod[] = ["get", "post", "put", "patch", "delete"];
const routes = listApiRoutes(path.join(process.cwd(), "src/app/api/v1"));

const implemented = routes.flatMap((route) => route.methods.map((method) => `${method.toUpperCase()} ${route.path}`));
const documented = Object.entries(openApiSpec.paths).flatMap(([p, item]) =>
  METHODS.filter((method) => item[method]).map((method) => `${method.toUpperCase()} ${p}`),
);

function operation(method: HttpMethod, p: string): Operation | undefined {
  return openApiSpec.paths[p]?.[method];
}

describe("OpenAPI spec coverage", () => {
  it("finds the API routes it checks, so an empty scan can't pass (#18 AC4)", () => {
    expect(implemented).toEqual(
      expect.arrayContaining([
        "POST /api/v1/auth/signup",
        "GET /api/v1/activities",
        "POST /api/v1/activities",
        "GET /api/v1/activities/{id}",
        "PATCH /api/v1/requests/{id}",
        "PATCH /api/v1/admin/users/{id}",
      ]),
    );
  });

  it("documents every /api/v1 route and method (#18 AC1, AC4)", () => {
    expect(implemented.filter((entry) => !documented.includes(entry))).toEqual([]);
  });

  it("documents nothing that isn't implemented (#18 AC4)", () => {
    expect(documented.filter((entry) => !implemented.includes(entry))).toEqual([]);
  });

  // 3.0, not 3.1: Swagger UI's 3.1 parser (apidom) breaks under Turbopack and every operation
  // spins forever when expanded (found in the Playwright MCP check).
  it("is an OpenAPI 3.0.3 document for the BuddyUp API (#18 AC1)", () => {
    expect(openApiSpec.openapi).toBe("3.0.3");
    expect(openApiSpec.info.title).toBe("BuddyUp API");
    expect(openApiSpec.components.securitySchemes.sessionCookie).toMatchObject({
      type: "apiKey",
      in: "cookie",
    });
  });

  it("gives every operation a unique id (#18 AC3)", () => {
    const ids = Object.values(openApiSpec.paths).flatMap((item) =>
      METHODS.flatMap((method) => item[method]?.operationId ?? []),
    );
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// One block per implemented route and method, read from the handler's own source.
describe.each(routes.flatMap((route) => route.methods.map((method) => ({ ...route, method: method as HttpMethod }))))(
  "$method $path",
  ({ method, path: p, source: raw }) => {
    // Match calls in code only: a comment like "no requireUser() here" must not count.
    const source = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const op = () => {
      const found = operation(method, p);
      if (!found) throw new Error(`${method.toUpperCase()} ${p} is not documented`);
      return found;
    };
    const signedIn = /require(User|Admin)\(/.test(source);

    it("has a summary and a tag (#18 AC3)", () => {
      expect(op().summary).not.toBe("");
      expect(op().tags.length).toBeGreaterThan(0);
    });

    it("states its auth requirement and documents 401 when it needs a session (#18 AC3)", () => {
      if (signedIn) {
        expect(op().security).toEqual([{ sessionCookie: [] }]);
        expect(op().responses).toHaveProperty("401");
      } else {
        expect(op().security).toEqual([]);
      }
    });

    it("documents 403 when it is admin only (#18 AC3)", () => {
      if (source.includes("requireAdmin(")) expect(op().responses).toHaveProperty("403");
    });

    it("documents 429 when it is rate limited (#18 AC3)", () => {
      if (source.includes("rateLimited(")) expect(op().responses).toHaveProperty("429");
    });

    it("documents its JSON request body and 400 (#18 AC3)", () => {
      if (method !== "post" && method !== "patch") return;
      expect(op().requestBody?.required).toBe(true);
      expect(op().requestBody?.content["application/json"].schema).toBeDefined();
      expect(op().responses).toHaveProperty("400");
    });

    it("documents each path parameter (#18 AC3)", () => {
      for (const name of [...p.matchAll(/\{(\w+)\}/g)].map((match) => match[1])) {
        expect(op().parameters).toContainEqual(expect.objectContaining({ name, in: "path", required: true }));
      }
    });

    it("documents its success response and 500 (#18 AC3)", () => {
      const success = method === "post" && source.includes("created(") ? "201" : "200";
      expect(op().responses[success]?.content?.["application/json"].schema).toBeDefined();
      expect(op().responses).toHaveProperty("500");
    });

    it("uses the shared error shape for every error response (#18 AC3)", () => {
      for (const [status, response] of Object.entries(op().responses)) {
        if (Number(status) < 400) continue;
        expect(response.content?.["application/json"].schema).toEqual({ $ref: "#/components/schemas/Error" });
      }
    });
  },
);

// Keywords JSON Schema 2020-12 has but OpenAPI 3.0's schema dialect doesn't.
function findOpenApi31Keywords(node: unknown, at = "#"): string[] {
  if (Array.isArray(node)) return node.flatMap((item, index) => findOpenApi31Keywords(item, `${at}/${index}`));
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) => {
    const here = `${at}/${key}`;
    const own =
      (key === "type" && Array.isArray(value)) ||
      ["$schema", "const", "examples", "prefixItems", "$defs"].includes(key)
        ? [here]
        : [];
    return [...own, ...findOpenApi31Keywords(value, here)];
  });
}

describe("OpenAPI 3.0 schema dialect", () => {
  it("uses no 3.1-only keywords anywhere in the document (#18 AC2)", () => {
    expect(findOpenApi31Keywords(openApiSpec.paths)).toEqual([]);
    expect(findOpenApi31Keywords(openApiSpec.components)).toEqual([]);
  });

  it("marks nullable fields the 3.0 way (#18 AC3)", () => {
    expect(openApiSpec.components.schemas.JoinRequest).toMatchObject({
      properties: { message: { type: "string", nullable: true } },
    });
  });
});

describe("request bodies", () => {
  it("come from the shared Zod schemas, so docs and validation can't drift (#18 AC3)", () => {
    const body = (method: HttpMethod, p: string) =>
      operation(method, p)?.requestBody?.content["application/json"].schema;
    expect(body("post", "/api/v1/activities")).toEqual(jsonBodySchema(createActivitySchema));
    expect(body("post", "/api/v1/auth/signup")).toEqual(jsonBodySchema(signupSchema));
    expect(body("patch", "/api/v1/requests/{id}")).toEqual(jsonBodySchema(updateJoinRequestSchema));
  });

  it("drop the JSON Schema dialect line, which OpenAPI sets for the whole document", () => {
    expect(jsonBodySchema(createActivitySchema)).not.toHaveProperty("$schema");
    expect(jsonBodySchema(createActivitySchema)).toMatchObject({
      type: "object",
      required: expect.arrayContaining(["title", "startTime"]),
    });
  });
});
