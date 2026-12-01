// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/api/http-error";
import { resetRateLimits } from "@/lib/auth/rate-limit";
import type { CurrentUser } from "@/lib/auth/session";
import { GET } from "@/app/api/v1/admin/reports/route";
import { PATCH as patchReport } from "@/app/api/v1/admin/reports/[id]/route";
import { PATCH as patchUser } from "@/app/api/v1/admin/users/[id]/route";

const ADMIN: CurrentUser = { id: "admin1", name: "Avery", email: "avery@northeastern.edu", role: "ADMIN" };
const requireAdmin = vi.hoisted(() => vi.fn<() => Promise<CurrentUser>>());
vi.mock("@/lib/auth/session", () => ({ requireAdmin: () => requireAdmin() }));

const service = vi.hoisted(() => ({
  listOpenReports: vi.fn(async () => []),
  resolveReport: vi.fn(async () => ({ id: "rep1", status: "DISMISSED", action: "DISMISS", resolvedById: "admin1" })),
  setUserStatus: vi.fn(async () => ({ id: "u9", status: "SUSPENDED" })),
}));
vi.mock("@/lib/services/admin", () => service);

function patchRequest(url: string, body: string, headers: Record<string, string> = {}) {
  return new Request(url, { method: "PATCH", headers: { "content-type": "application/json", ...headers }, body });
}

const callers = {
  "GET /admin/reports": () => GET(),
  "PATCH /admin/reports/:id": () =>
    patchReport(patchRequest("http://localhost/api/v1/admin/reports/rep1", '{"action":"DISMISS"}'), {
      params: Promise.resolve({ id: "rep1" }),
    }),
  "PATCH /admin/users/:id": () =>
    patchUser(patchRequest("http://localhost/api/v1/admin/users/u9", '{"status":"SUSPENDED"}'), {
      params: Promise.resolve({ id: "u9" }),
    }),
};

beforeEach(() => {
  resetRateLimits();
  requireAdmin.mockReset();
  requireAdmin.mockResolvedValue(ADMIN);
  for (const fn of Object.values(service)) fn.mockClear();
});

describe("admin API hardening (security)", () => {
  it.each(Object.entries(callers))("%s answers 200 with Cache-Control: no-store", async (_name, call) => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it.each(Object.entries(callers))("%s sends Cache-Control: no-store on errors too", async (_name, call) => {
    requireAdmin.mockRejectedValue(new HttpError(403, "FORBIDDEN", "You don't have access to this."));
    const response = await call();
    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rejects an oversized report action with 400 and never calls the service", async () => {
    const response = await patchReport(
      patchRequest("http://localhost/api/v1/admin/reports/rep1", JSON.stringify({ action: "x".repeat(4000) })),
      { params: Promise.resolve({ id: "rep1" }) },
    );
    expect(response.status).toBe(400);
    expect(service.resolveReport).not.toHaveBeenCalled();
  });

  it("rejects an oversized user status body with 400 and never calls the service", async () => {
    const response = await patchUser(
      patchRequest("http://localhost/api/v1/admin/users/u9", '{"status":"SUSPENDED"}', { "content-length": "99999" }),
      { params: Promise.resolve({ id: "u9" }) },
    );
    expect(response.status).toBe(400);
    expect(service.setUserStatus).not.toHaveBeenCalled();
  });
});
