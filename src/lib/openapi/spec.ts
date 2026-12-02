export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

export type JsonSchema = Record<string, unknown>;

export type Parameter = {
  name: string;
  in: "path" | "query";
  required: boolean;
  description: string;
  schema: JsonSchema;
};

export type MediaContent = { "application/json": { schema: JsonSchema } };

export type OperationResponse = { description: string; content?: MediaContent; headers?: JsonSchema };

export type Operation = {
  operationId: string;
  summary: string;
  description?: string;
  tags: string[];
  security: Record<string, string[]>[];
  parameters?: Parameter[];
  requestBody?: { required: boolean; content: MediaContent };
  responses: Record<string, OperationResponse>;
};

export type PathItem = Partial<Record<HttpMethod, Operation>>;

export type OpenApiDocument = {
  openapi: "3.1.0";
  info: { title: string; version: string; description: string };
  servers: { url: string }[];
  tags: { name: string; description: string }[];
  paths: Record<string, PathItem>;
  components: { securitySchemes: Record<string, JsonSchema>; schemas: Record<string, JsonSchema> };
};

export function jsonBodySchema(schema: unknown): JsonSchema {
  void schema;
  throw new Error("not implemented");
}

export const openApiSpec: OpenApiDocument = {
  openapi: "3.1.0",
  info: { title: "", version: "", description: "" },
  servers: [],
  tags: [],
  paths: {},
  components: { securitySchemes: {}, schemas: {} },
};
