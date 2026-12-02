import { z } from "zod";
import { CATEGORY_VALUES } from "@/lib/constants/categories";
import { createActivitySchema } from "@/lib/validation/activity";
import { FEED_DATE_VALUES } from "@/lib/validation/activity-feed";
import { resolveReportSchema, updateUserStatusSchema } from "@/lib/validation/admin";
import { signupSchema } from "@/lib/validation/auth";
import { createJoinRequestSchema, updateJoinRequestSchema } from "@/lib/validation/join-requests";
import { createReportSchema } from "@/lib/validation/reports";
import { updateProfileSchema } from "@/lib/validation/users";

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
  openapi: "3.0.3";
  info: { title: string; version: string; description: string };
  servers: { url: string }[];
  tags: { name: string; description: string }[];
  paths: Record<string, PathItem>;
  components: { securitySchemes: Record<string, JsonSchema>; schemas: Record<string, JsonSchema> };
};

// OpenAPI 3.0.3, not 3.1: Swagger UI's 3.1 parser (apidom) breaks under Turbopack, and every
// operation spun forever when expanded. 3.0 goes through its older parser.
//
// Request bodies are generated from the same Zod schemas the handlers parse with, so the docs
// can't drift from validation. Refinements Zod can't express in JSON Schema (the
// @northeastern.edu rule, character rules) are described in the operation text instead.
export function jsonBodySchema(schema: z.ZodType): JsonSchema {
  const generated: JsonSchema = z.toJSONSchema(schema, { io: "input", target: "openapi-3.0" });
  return Object.fromEntries(Object.entries(generated).filter(([key]) => key !== "$schema"));
}

const ERROR = { $ref: "#/components/schemas/Error" };
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: JsonSchema): MediaContent => ({ "application/json": { schema } });

function error(description: string): OperationResponse {
  return { description, content: json(ERROR) };
}

function success(description: string, schema: JsonSchema): OperationResponse {
  return {
    description,
    content: json({ type: "object", required: ["data"], properties: { data: schema } }),
  };
}

function body(schema: z.ZodType): Operation["requestBody"] {
  return { required: true, content: json(jsonBodySchema(schema)) };
}

function idParam(name: string, what: string): Parameter {
  return {
    name,
    in: "path",
    required: true,
    description: `The ${what}'s id. Anything that isn't a valid id gets 404.`,
    schema: { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" },
  };
}

const SESSION = [{ sessionCookie: [] }];
const PUBLIC: Operation["security"] = [];

const R400 = error("Invalid input. `fields` lists the message for each field.");
const R401 = error("Not signed in (`UNAUTHENTICATED`).");
const R403 = error("Signed in, but not allowed (`FORBIDDEN`).");
const R404 = error("Not found (`NOT_FOUND`).");
const R500 = error("Unexpected error (`INTERNAL_ERROR`).");
const R429: OperationResponse = {
  ...error("Too many attempts (`RATE_LIMITED`)."),
  headers: { "Retry-After": { description: "Seconds to wait.", schema: { type: "integer" } } },
};
const conflict = (codes: string) => error(`Conflict: ${codes}.`);

const isoDate = { type: "string", format: "date-time" };
const nullable = (type: string) => ({ type, nullable: true });
const enumOf = (values: readonly string[]) => ({ type: "string", enum: [...values] });

const CATEGORY = enumOf(CATEGORY_VALUES);
const ACTIVITY_STATUS = enumOf(["OPEN", "FULL", "CANCELLED", "COMPLETED"]);
const REQUEST_STATUS = enumOf(["PENDING", "APPROVED", "DECLINED", "WITHDRAWN"]);

function object(properties: Record<string, JsonSchema>, description?: string): JsonSchema {
  return {
    type: "object",
    ...(description ? { description } : {}),
    required: Object.keys(properties),
    properties,
  };
}

const schemas: Record<string, JsonSchema> = {
  Error: object({
    error: {
      type: "object",
      required: ["code", "message"],
      properties: {
        code: { type: "string", example: "VALIDATION_ERROR" },
        message: { type: "string", description: "Shown to the user as is." },
        fields: {
          type: "object",
          description: "Per-field messages, for 400 validation errors.",
          additionalProperties: { type: "array", items: { type: "string" } },
        },
      },
    },
  }),
  Activity: object(
    {
      id: { type: "string" },
      hostId: { type: "string" },
      title: { type: "string" },
      description: { type: "string" },
      category: CATEGORY,
      startTime: isoDate,
      location: { type: "string" },
      capacity: { type: "integer" },
      status: ACTIVITY_STATUS,
      createdAt: isoDate,
      updatedAt: isoDate,
      memberCount: { type: "integer", description: "The host counts as the first member." },
      spotsLeft: { type: "integer" },
    },
    "A newly created activity.",
  ),
  FeedActivity: object({
    id: { type: "string" },
    title: { type: "string" },
    category: CATEGORY,
    startTime: isoDate,
    location: { type: "string" },
    hostName: { type: "string" },
    capacity: { type: "integer" },
    memberCount: { type: "integer", description: "The host plus approved requests." },
    spotsLeft: { type: "integer" },
    viewer: {
      type: "string",
      nullable: true,
      enum: ["HOSTING", "JOINED", "REQUESTED", null],
      description: "The signed-in user's relation to the activity.",
    },
  }),
  ActivityDetail: object({
    id: { type: "string" },
    title: { type: "string" },
    category: CATEGORY,
    description: { type: "string" },
    startTime: isoDate,
    location: { type: "string" },
    capacity: { type: "integer" },
    status: ACTIVITY_STATUS,
    host: object({
      id: { type: "string" },
      name: { type: "string" },
      major: nullable("string"),
      gradYear: nullable("integer"),
    }),
    members: {
      type: "array",
      description: "The host first, then approved members in approval order.",
      items: object({ id: { type: "string" }, name: { type: "string" } }),
    },
    memberCount: { type: "integer" },
    spotsLeft: { type: "integer" },
    pendingCount: { ...nullable("integer"), description: "Pending requests; null unless you host it." },
    viewer: {
      type: "object",
      required: ["state"],
      properties: {
        state: enumOf(["host", "can-request", "pending", "approved", "declined", "full", "closed"]),
        requestId: { type: "string", description: "Your request, when you have one." },
      },
    },
  }),
  JoinRequest: object({
    id: { type: "string" },
    activityId: { type: "string" },
    status: REQUEST_STATUS,
    message: nullable("string"),
    createdAt: isoDate,
  }),
  Decision: {
    allOf: [
      ref("JoinRequest"),
      object({
        activity: object(
          {
            id: { type: "string" },
            capacity: { type: "integer" },
            spotsTaken: { type: "integer" },
            status: ACTIVITY_STATUS,
          },
          "Capacity after the decision. Show these numbers rather than computing your own.",
        ),
      }),
    ],
  },
  HostRequests: object({
    activity: object({
      id: { type: "string" },
      title: { type: "string" },
      capacity: { type: "integer" },
      status: ACTIVITY_STATUS,
      spotsTaken: { type: "integer" },
      spotsLeft: { type: "integer" },
    }),
    requests: {
      type: "array",
      items: object({
        id: { type: "string" },
        message: nullable("string"),
        createdAt: isoDate,
        requester: object({
          id: { type: "string" },
          name: { type: "string" },
          major: nullable("string"),
          gradYear: nullable("integer"),
          interests: { type: "array", items: { type: "string" } },
        }),
      }),
    },
  }),
  Report: object({
    id: { type: "string" },
    targetType: enumOf(["ACTIVITY", "USER"]),
    targetId: { type: "string" },
    reason: enumOf(["SPAM", "HARASSMENT", "UNSAFE", "OTHER"]),
    status: enumOf(["OPEN", "DISMISSED", "ACTIONED"]),
    createdAt: isoDate,
  }),
  AdminReport: object({
    id: { type: "string" },
    targetType: enumOf(["ACTIVITY", "USER"]),
    targetId: { type: "string" },
    target: object({ label: nullable("string"), removed: { type: "boolean" } }),
    reason: enumOf(["SPAM", "HARASSMENT", "UNSAFE", "OTHER"]),
    details: nullable("string"),
    reporter: object({ id: { type: "string" }, name: { type: "string" } }),
    createdAt: isoDate,
  }),
  ResolvedReport: object({
    id: { type: "string" },
    status: enumOf(["DISMISSED", "ACTIONED"]),
    action: enumOf(["DISMISS", "REMOVE_ACTIVITY", "SUSPEND_USER"]),
    resolvedById: { type: "string" },
  }),
  UserStatus: object({ id: { type: "string" }, status: enumOf(["ACTIVE", "SUSPENDED"]) }),
  NewUser: object({ id: { type: "string" }, name: { type: "string" }, email: { type: "string" } }),
  PublicProfile: object(
    {
      id: { type: "string" },
      name: { type: "string" },
      major: nullable("string"),
      gradYear: nullable("integer"),
      interests: { type: "array", items: { type: "string" } },
    },
    "What other students see: never email, role or account status.",
  ),
  MyProfile: {
    allOf: [ref("PublicProfile"), object({ email: { type: "string" } })],
  },
};

export const openApiSpec: OpenApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "BuddyUp API",
    version: "1.0.0",
    description: [
      "REST API behind the BuddyUp web app, also used by the mobile app.",
      "",
      "- JSON only. Dates are ISO 8601 strings in UTC.",
      "- Success: `{ \"data\": ... }`. Errors: `{ \"error\": { \"code\", \"message\", \"fields\"? } }`.",
      "- Sign in through Auth.js (the web app's log in page); the session cookie then authenticates these calls.",
    ].join("\n"),
  },
  servers: [{ url: "/" }],
  tags: [
    { name: "Auth", description: "Accounts" },
    { name: "Users", description: "Profiles" },
    { name: "Activities", description: "Posting and finding activities" },
    { name: "Join requests", description: "Asking to join, and the host's decisions" },
    { name: "Reports", description: "Flagging activities and users" },
    { name: "Admin", description: "Moderation, for admins only" },
  ],
  paths: {
    "/api/v1/auth/signup": {
      post: {
        operationId: "signUp",
        summary: "Create an account",
        description:
          "Only `@northeastern.edu` email addresses. Passwords are hashed with bcrypt and never returned. Limited to 5 sign-ups per IP every 15 minutes.",
        tags: ["Auth"],
        security: PUBLIC,
        requestBody: body(signupSchema),
        responses: {
          "201": success("Account created.", ref("NewUser")),
          "400": R400,
          "409": conflict("`EMAIL_TAKEN`"),
          "429": R429,
          "500": R500,
        },
      },
    },
    "/api/v1/users/me": {
      get: {
        operationId: "getMyProfile",
        summary: "Read your own profile",
        tags: ["Users"],
        security: SESSION,
        responses: {
          "200": success("Your profile.", ref("MyProfile")),
          "401": R401,
          "404": R404,
          "429": R429,
          "500": R500,
        },
      },
      patch: {
        operationId: "updateMyProfile",
        summary: "Update your own profile",
        description: "Send only the fields to change.",
        tags: ["Users"],
        security: SESSION,
        requestBody: body(updateProfileSchema),
        responses: {
          "200": success("The updated profile.", ref("MyProfile")),
          "400": R400,
          "401": R401,
          "404": R404,
          "429": R429,
          "500": R500,
        },
      },
    },
    "/api/v1/users/{id}": {
      get: {
        operationId: "getPublicProfile",
        summary: "Read a student's public profile",
        description: "Missing and suspended accounts both give 404.",
        tags: ["Users"],
        security: SESSION,
        parameters: [idParam("id", "user")],
        responses: {
          "200": success("The public profile.", ref("PublicProfile")),
          "401": R401,
          "404": R404,
          "429": R429,
          "500": R500,
        },
      },
    },
    "/api/v1/activities": {
      get: {
        operationId: "listActivities",
        summary: "List upcoming activities (Explore feed)",
        description:
          "Open or full activities that haven't started, soonest first, at most 50. Days are counted in campus time (America/New_York).",
        tags: ["Activities"],
        security: SESSION,
        parameters: [
          {
            name: "category",
            in: "query",
            required: false,
            description: "Only this category. Leave it out for all.",
            schema: CATEGORY,
          },
          {
            name: "date",
            in: "query",
            required: false,
            description: "`today`, `week` (the next 7 days, counting today) or `all`.",
            schema: { ...enumOf(FEED_DATE_VALUES), default: "all" },
          },
        ],
        responses: {
          "200": success("The feed.", { type: "array", items: ref("FeedActivity") }),
          "400": R400,
          "401": R401,
          "500": R500,
        },
      },
      post: {
        operationId: "createActivity",
        summary: "Post an activity",
        description: "The start time must be in the future. You become the host and its first member.",
        tags: ["Activities"],
        security: SESSION,
        requestBody: body(createActivitySchema),
        responses: {
          "201": success("The new activity.", ref("Activity")),
          "400": R400,
          "401": R401,
          "500": R500,
        },
      },
    },
    "/api/v1/activities/{id}": {
      get: {
        operationId: "getActivity",
        summary: "Read an activity",
        description: "Includes the host's public summary, the members, and what you can do (`viewer`).",
        tags: ["Activities"],
        security: SESSION,
        parameters: [idParam("id", "activity")],
        responses: {
          "200": success("The activity.", ref("ActivityDetail")),
          "401": R401,
          "404": R404,
          "500": R500,
        },
      },
    },
    "/api/v1/activities/{id}/requests": {
      post: {
        operationId: "requestToJoin",
        summary: "Ask to join an activity",
        description: "The optional message goes to the host.",
        tags: ["Join requests"],
        security: SESSION,
        parameters: [idParam("id", "activity")],
        requestBody: body(createJoinRequestSchema),
        responses: {
          "201": success("Your pending request.", ref("JoinRequest")),
          "400": R400,
          "401": R401,
          "403": R403,
          "404": R404,
          "409": conflict("`DUPLICATE_REQUEST`, `ACTIVITY_FULL` or `INVALID_STATE`"),
          "429": R429,
          "500": R500,
        },
      },
      get: {
        operationId: "listJoinRequests",
        summary: "List the pending requests for an activity you host",
        tags: ["Join requests"],
        security: SESSION,
        parameters: [idParam("id", "activity")],
        responses: {
          "200": success("The activity's capacity and its pending requests.", ref("HostRequests")),
          "401": R401,
          "403": R403,
          "404": R404,
          "429": R429,
          "500": R500,
        },
      },
    },
    "/api/v1/requests/{id}": {
      patch: {
        operationId: "updateJoinRequest",
        summary: "Approve, decline or withdraw a join request",
        description:
          "The host sends `APPROVED` or `DECLINED`; the requester sends `WITHDRAWN`. A decision also returns the activity's capacity after it.",
        tags: ["Join requests"],
        security: SESSION,
        parameters: [idParam("id", "join request")],
        requestBody: body(updateJoinRequestSchema),
        responses: {
          "200": success("The updated request.", { oneOf: [ref("Decision"), ref("JoinRequest")] }),
          "400": R400,
          "401": R401,
          "403": R403,
          "404": R404,
          "409": conflict("`ACTIVITY_FULL` or `INVALID_STATE`"),
          "429": R429,
          "500": R500,
        },
      },
    },
    "/api/v1/reports": {
      post: {
        operationId: "createReport",
        summary: "Report an activity or a user",
        tags: ["Reports"],
        security: SESSION,
        requestBody: body(createReportSchema),
        responses: {
          "201": success("The report.", ref("Report")),
          "400": R400,
          "401": R401,
          "403": R403,
          "404": R404,
          "409": conflict("`ALREADY_REPORTED`"),
          "429": R429,
          "500": R500,
        },
      },
    },
    "/api/v1/admin/reports": {
      get: {
        operationId: "listOpenReports",
        summary: "List open reports",
        tags: ["Admin"],
        security: SESSION,
        responses: {
          "200": success("Open reports.", { type: "array", items: ref("AdminReport") }),
          "401": R401,
          "403": R403,
          "429": R429,
          "500": R500,
        },
      },
    },
    "/api/v1/admin/reports/{id}": {
      patch: {
        operationId: "resolveReport",
        summary: "Resolve a report",
        description: "Dismiss it, remove the reported activity, or suspend the reported user.",
        tags: ["Admin"],
        security: SESSION,
        parameters: [idParam("id", "report")],
        requestBody: body(resolveReportSchema),
        responses: {
          "200": success("The resolved report.", ref("ResolvedReport")),
          "400": R400,
          "401": R401,
          "403": R403,
          "404": R404,
          "409": conflict("`INVALID_STATE`, `CONCURRENT_UPDATE` or `TARGET_REMOVED`"),
          "429": R429,
          "500": R500,
        },
      },
    },
    "/api/v1/admin/users/{id}": {
      patch: {
        operationId: "setUserStatus",
        summary: "Suspend or reinstate a user",
        description: "A suspended user can't sign in and loses access at once.",
        tags: ["Admin"],
        security: SESSION,
        parameters: [idParam("id", "user")],
        requestBody: body(updateUserStatusSchema),
        responses: {
          "200": success("The user's new status.", ref("UserStatus")),
          "400": R400,
          "401": R401,
          "403": R403,
          "404": R404,
          "409": conflict("`INVALID_STATE` or `CONCURRENT_UPDATE`"),
          "429": R429,
          "500": R500,
        },
      },
    },
  },
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "authjs.session-token",
        description:
          "The Auth.js session cookie (httpOnly; `__Secure-authjs.session-token` over HTTPS), set when you log in on the web app.",
      },
    },
    schemas,
  },
};
