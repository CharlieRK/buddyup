// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import type { ActivityStatus, JoinRequestStore, JoinRequestTx } from "@/lib/services/join-request-store";
import { HOST_LIST_RATE_LIMIT } from "@/lib/services/join-request-policy";
import { GET } from "@/app/api/v1/activities/[id]/requests/route";

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const transaction = vi.fn();
const store = { transaction, listForUser: async () => [] } as unknown as JoinRequestStore;
vi.mock("@/lib/services/join-request-store", () => ({ getJoinRequestStore: () => store }));

const user = (id: string): CurrentUser => ({ id, name: "Ada", email: "ada@northeastern.edu", role: "USER" });

function call(id: string) {
  return GET(new Request("http://localhost/api/v1/activities/x/requests", { method: "GET" }), {
    params: Promise.resolve({ id }),
  });
}

// The store deliberately returns more than it should (email, passwordHash), to prove the response
// is built from an explicit mapping.
function useTx(status: ActivityStatus = "OPEN", approvedCount = 1) {
  const listPendingForActivity = vi.fn(async () => [
    {
      id: "r1",
      message: "Can I join?",
      createdAt: new Date("2026-12-01T14:00:00.000Z"),
      requester: {
        id: "u9",
        name: "Grace",
        major: "Physics",
        gradYear: 2028,
        interests: ["Hiking"],
        email: "grace@northeastern.edu",
        passwordHash: "$2a$10$secret",
      },
    },
  ]);
  const tx = {
    getActivityForJoin: async (id: string) =>
      id === "act1"
        ? { id: "act1", hostId: "host1", hostName: "Hana", title: "Pickup soccer", capacity: 4, status, approvedCount }
        : null,
    listPendingForActivity,
  } as unknown as JoinRequestTx;
  transaction.mockImplementation((fn: (t: JoinRequestTx) => Promise<unknown>) => fn(tx));
  return { listPendingForActivity };
}

beforeEach(() => {
  resetRateLimits();
  transaction.mockReset();
  useTx();
  requireUser.mockReset();
  requireUser.mockResolvedValue(user("host1"));
});

describe("GET /api/v1/activities/:id/requests (US-08)", () => {
  it("returns 401 when not signed in", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    const response = await call("act1");
    expect(response.status).toBe(401);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("answers 200 with the activity summary and the pending requests for the host (US-08 AC1)", async () => {
    const response = await call("act1");
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({
      activity: { id: "act1", title: "Pickup soccer", capacity: 4, status: "OPEN", spotsTaken: 2, spotsLeft: 2 },
      requests: [
        {
          id: "r1",
          message: "Can I join?",
          createdAt: "2026-12-01T14:00:00.000Z",
          requester: { id: "u9", name: "Grace", major: "Physics", gradYear: 2028, interests: ["Hiking"] },
        },
      ],
    });
  });

  it("never includes email or passwordHash in the response body (US-08 security)", async () => {
    const text = await (await call("act1")).text();
    expect(text).not.toContain("email");
    expect(text).not.toContain("passwordHash");
    expect(text).not.toContain("grace@northeastern.edu");
    expect(text).not.toContain("secret");
  });

  it.each(["OPEN", "FULL", "CANCELLED"] as const)(
    "answers 403 to a user who is not the host of a %s activity (US-08 security)",
    async (status) => {
      const { listPendingForActivity } = useTx(status);
      requireUser.mockResolvedValue(user("stranger"));
      const response = await call("act1");
      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe("FORBIDDEN");
      expect(listPendingForActivity).not.toHaveBeenCalled();
    },
  );

  it("answers 404 for an activity that does not exist (US-08 AC1)", async () => {
    expect((await call("missing1")).status).toBe(404);
  });

  it("answers 404 for a malformed id without touching the store (US-08 security)", async () => {
    for (const id of ["a b", "x".repeat(65), "../etc"]) expect((await call(id)).status).toBe(404);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("rate limits per user with 429 RATE_LIMITED and Retry-After after the limit (US-08 security)", async () => {
    for (let i = 0; i < HOST_LIST_RATE_LIMIT.limit; i += 1) expect((await call("act1")).status).toBe(200);
    const blocked = await call("act1");
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
  });

  it("limits each user separately (US-08 security)", async () => {
    for (let i = 0; i < HOST_LIST_RATE_LIMIT.limit + 1; i += 1) await call("act1");
    requireUser.mockResolvedValue(user("host2"));
    expect((await call("act1")).status).toBe(403);
  });

  it("checks authentication before spending any rate limit (US-08 security)", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    for (let i = 0; i < HOST_LIST_RATE_LIMIT.limit + 1; i += 1) await call("act1");
    requireUser.mockResolvedValue(user("host1"));
    expect((await call("act1")).status).toBe(200);
  });
});
