// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import type { JoinRequestStore, JoinRequestTx } from "@/lib/services/join-request-store";
import {
  DECISION_RATE_LIMIT,
  PATCH_AGGREGATE_RATE_LIMIT,
  WITHDRAW_RATE_LIMIT,
} from "@/lib/services/join-request-policy";
import { PATCH } from "@/app/api/v1/requests/[id]/route";

const requireUser = vi.fn<() => Promise<CurrentUser>>();
vi.mock("@/lib/auth/session", () => ({ requireUser: () => requireUser() }));

const transaction = vi.fn();
const store = { transaction, listForUser: async () => [] } as unknown as JoinRequestStore;
vi.mock("@/lib/services/join-request-store", () => ({ getJoinRequestStore: () => store }));

const user = (id: string): CurrentUser => ({ id, name: "Ada", email: "ada@northeastern.edu", role: "USER" });

type Init = { contentType?: string | null; body?: string };

function call(id: string, status: string, init: Init = {}) {
  const headers: Record<string, string> = {};
  if (init.contentType !== null) headers["content-type"] = init.contentType ?? "application/json";
  return PATCH(
    new Request("http://localhost/api/v1/requests/x", {
      method: "PATCH",
      headers,
      body: init.body ?? JSON.stringify({ status }),
    }),
    { params: Promise.resolve({ id }) },
  );
}

const notFound = () => new HttpError(404, "NOT_FOUND", "That request doesn't exist.");

// A fake transaction body: request r1 is pending on act1, hosted by host1; capacity and approved
// count are adjustable per test.
function useTx(options: { capacity?: number; approvedCount?: number; activityStatus?: "OPEN" | "FULL" } = {}) {
  const { capacity = 4, approvedCount = 0, activityStatus = "OPEN" } = options;
  const transitionRequest = vi.fn<JoinRequestTx["transitionRequest"]>(async (id, _from, to) => ({
    id,
    activityId: "act1",
    userId: "u9",
    message: null,
    status: to,
    createdAt: new Date("2026-12-01T14:00:00.000Z"),
  }));
  const markActivityFull = vi.fn(async () => true);
  const tx = {
    findRequestWithActivity: async (id: string) => ({
      id,
      activityId: "act1",
      userId: "u9",
      message: null,
      status: "PENDING" as const,
      createdAt: new Date("2026-12-01T14:00:00.000Z"),
      activity: { id: "act1", hostId: "host1", status: activityStatus },
    }),
    getActivityForJoin: async () => ({
      id: "act1",
      hostId: "host1",
      hostName: "Hana",
      title: "Pickup soccer",
      capacity,
      status: activityStatus,
      approvedCount,
    }),
    transitionRequest,
    markActivityFull,
  } as unknown as JoinRequestTx;
  transaction.mockImplementation((fn: (t: JoinRequestTx) => Promise<unknown>) => fn(tx));
  return { transitionRequest, markActivityFull };
}

beforeEach(() => {
  resetRateLimits();
  transaction.mockReset();
  transaction.mockRejectedValue(notFound());
  requireUser.mockReset();
  requireUser.mockResolvedValue(user("host1"));
});

describe("PATCH /api/v1/requests/:id as the host (US-08)", () => {
  it("returns 401 when not signed in", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    expect((await call("r1", "APPROVED")).status).toBe(401);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("approves a pending request and answers 200 with the new capacity (US-08 AC2)", async () => {
    useTx({ capacity: 4, approvedCount: 1 });
    const response = await call("r1", "APPROVED");
    expect(response.status).toBe(200);
    expect((await response.json()).data).toMatchObject({
      id: "r1",
      status: "APPROVED",
      activity: { id: "act1", capacity: 4, spotsTaken: 3, status: "OPEN" },
    });
  });

  it("declines a pending request and answers 200 (US-08 AC2)", async () => {
    useTx();
    const response = await call("r1", "DECLINED");
    expect(response.status).toBe(200);
    expect((await response.json()).data).toMatchObject({ id: "r1", status: "DECLINED" });
  });

  it("runs an approval in a Serializable transaction (US-08 AC3)", async () => {
    transaction.mockRejectedValue(notFound());
    await call("r1", "APPROVED");
    expect(transaction.mock.calls[0]?.[1]).toEqual({ isolation: "Serializable" });
  });

  it("answers 409 ACTIVITY_FULL when the activity is full, enforced on the server (US-08 AC3)", async () => {
    const { transitionRequest } = useTx({ capacity: 3, approvedCount: 2 });
    const response = await call("r1", "APPROVED");
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("ACTIVITY_FULL");
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("marks the activity FULL and returns FULL when the last spot is filled (US-08 AC4)", async () => {
    const { markActivityFull } = useTx({ capacity: 3, approvedCount: 1 });
    const response = await call("r1", "APPROVED");
    expect(response.status).toBe(200);
    expect(markActivityFull).toHaveBeenCalledWith("act1");
    expect((await response.json()).data.activity).toEqual({
      id: "act1",
      capacity: 3,
      spotsTaken: 3,
      status: "FULL",
    });
  });

  it("answers 403 to a user who is not the host (US-08 security)", async () => {
    useTx();
    requireUser.mockResolvedValue(user("stranger"));
    const response = await call("r1", "APPROVED");
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
  });
});

describe("PATCH /api/v1/requests/:id rate limits (US-08 security)", () => {
  it("counts malformed JSON against an aggregate limit, so it eventually answers 429 with Retry-After (US-08 security)", async () => {
    for (let i = 0; i < PATCH_AGGREGATE_RATE_LIMIT.limit; i += 1) {
      expect((await call("r1", "", { body: "{not json" })).status).toBe(400);
    }
    const blocked = await call("r1", "", { body: "{not json" });
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
  });

  it("counts wrong content types and malformed ids against the aggregate limit too (US-08 security)", async () => {
    for (let i = 0; i < PATCH_AGGREGATE_RATE_LIMIT.limit; i += 1) {
      const response = i % 2 === 0 ? await call("r1", "APPROVED", { contentType: "text/plain" }) : await call("a b", "APPROVED");
      expect([400, 404]).toContain(response.status);
    }
    expect((await call("r1", "APPROVED")).status).toBe(429);
  });

  it("answers 401 before the aggregate limit is touched (US-08 security)", async () => {
    requireUser.mockRejectedValue(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    for (let i = 0; i < PATCH_AGGREGATE_RATE_LIMIT.limit + 1; i += 1) await call("r1", "APPROVED");
    requireUser.mockResolvedValue(user("host1"));
    expect((await call("r1", "APPROVED")).status).toBe(404);
  });

  it("does not spend the withdraw or decision bucket on requests that fail validation (US-08 security)", async () => {
    for (let i = 0; i < DECISION_RATE_LIMIT.limit + 5; i += 1) {
      expect((await call("r1", "", { body: "{not json" })).status).toBe(400);
    }
    expect((await call("r1", "APPROVED")).status).toBe(404);
    expect((await call("r1", "WITHDRAWN")).status).toBe(404);
  });

  it("answers 429 to the decision after the decision limit and still allows withdrawals (US-08 security)", async () => {
    for (let i = 0; i < DECISION_RATE_LIMIT.limit; i += 1) {
      expect((await call("r1", i % 2 === 0 ? "APPROVED" : "DECLINED")).status).toBe(404);
    }
    const blocked = await call("r1", "APPROVED");
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect((await call("r1", "WITHDRAWN")).status).toBe(404);
  });

  it("answers 429 to a withdrawal after the withdraw limit and still allows decisions (US-08 security)", async () => {
    for (let i = 0; i < WITHDRAW_RATE_LIMIT.limit; i += 1) {
      expect((await call("r1", "WITHDRAWN")).status).toBe(404);
    }
    expect((await call("r1", "WITHDRAWN")).status).toBe(429);
    expect((await call("r1", "APPROVED")).status).toBe(404);
    expect((await call("r1", "DECLINED")).status).toBe(404);
  });

  it("limits each host separately (US-08 security)", async () => {
    for (let i = 0; i < DECISION_RATE_LIMIT.limit + 1; i += 1) await call("r1", "APPROVED");
    requireUser.mockResolvedValue(user("host2"));
    expect((await call("r1", "APPROVED")).status).toBe(404);
  });
});
