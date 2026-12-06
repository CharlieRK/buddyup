// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  db: { activity: { create: vi.fn() } },
}));
vi.mock("@/lib/auth/session", () => ({ requireUser: vi.fn() }));

import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/api/http-error";
import { POST } from "@/app/api/v1/activities/route";

const body = () => ({
  title: "Pickup basketball",
  category: "SPORTS",
  description: "All levels",
  startTime: new Date(Date.now() + 3600_000).toISOString(),
  location: "Marino Center",
  capacity: 4,
});

const post = (payload: unknown, raw = false) =>
  POST(
    new Request("http://localhost/api/v1/activities", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: raw ? (payload as string) : JSON.stringify(payload),
    }),
  );

describe("POST /api/v1/activities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue({
      id: "host-1",
      name: "Host",
      email: "host@northeastern.edu",
      role: "USER",
    });
    vi.mocked(db.activity.create).mockImplementation((async ({ data }: { data: Record<string, unknown> }) => ({
      id: "act-1",
      status: "OPEN",
      createdAt: new Date("2026-11-25T12:00:00Z"),
      updatedAt: new Date("2026-11-25T12:00:00Z"),
      ...data,
    })) as never);
  });

  it("returns 401 when not signed in", async () => {
    vi.mocked(requireUser).mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const res = await post(body());
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHENTICATED");
    expect(db.activity.create).not.toHaveBeenCalled();
  });

  it("checks auth before parsing the body", async () => {
    vi.mocked(requireUser).mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const res = await post("{not json", true);
    expect(res.status).toBe(401);
  });

  it("returns 201 with the new activity (US-04 AC1, AC4)", async () => {
    const res = await post(body());
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data).toMatchObject({
      id: "act-1",
      hostId: "host-1",
      title: "Pickup basketball",
      category: "SPORTS",
      capacity: 4,
      status: "OPEN",
    });
  });

  it("serializes dates as ISO 8601 UTC strings (US-04 AC4)", async () => {
    const payload = body();
    const { data } = await (await post(payload)).json();
    expect(data.startTime).toBe(payload.startTime);
    expect(data.createdAt).toBe("2026-11-25T12:00:00.000Z");
  });

  it("counts the host as the first member (US-04 AC5)", async () => {
    const { data } = await (await post({ ...body(), capacity: 6 })).json();
    expect(data.memberCount).toBe(1);
    expect(data.spotsLeft).toBe(5);
  });

  it("uses the signed-in user as host, ignoring a hostId in the body (US-04 AC1)", async () => {
    await post({ ...body(), hostId: "someone-else" });
    const { data } = vi.mocked(db.activity.create).mock.calls[0][0];
    expect(data.hostId).toBe("host-1");
  });

  it("returns 400 with field errors for a past start time (US-04 AC3)", async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const res = await post({ ...body(), startTime: past });
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.fields.startTime).toBeDefined();
    expect(db.activity.create).not.toHaveBeenCalled();
  });

  it("returns 400 for capacity above 20 (US-04 AC1)", async () => {
    const res = await post({ ...body(), capacity: 21 });
    expect(res.status).toBe(400);
    expect((await res.json()).error.fields.capacity).toBeDefined();
  });

  it("returns 400 for an unknown category (US-04 AC2)", async () => {
    const res = await post({ ...body(), category: "MUSIC" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.fields.category).toBeDefined();
  });

  it("returns 400 for a malformed JSON body", async () => {
    const res = await post("{not json", true);
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
  });

  // Size and type limits, like the other JSON routes (AGENTS.md §2.3, §7: limit input sizes).
  it("returns 400, not 413, for a body over the size cap, without creating anything", async () => {
    const res = await post({ ...body(), description: "x".repeat(20_000) });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatchObject({ code: "VALIDATION_ERROR", message: "The request is too large." });
    expect(db.activity.create).not.toHaveBeenCalled();
  });

  it("returns 400 for a body that isn't sent as JSON", async () => {
    const res = await POST(
      new Request("http://localhost/api/v1/activities", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify(body()),
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
    expect(db.activity.create).not.toHaveBeenCalled();
  });

  it("still accepts the largest valid activity, in multi-byte characters", async () => {
    const res = await post({
      ...body(),
      title: "运".repeat(80),
      description: "动".repeat(500),
      location: "场".repeat(120),
    });
    expect(res.status).toBe(201);
  });
});
