// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "@/lib/auth/session";
import type { AdminStore, AdminTx, ModerationUser } from "@/lib/services/admin-store";
import { setUserStatus } from "@/lib/services/admin";

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/auth/user-store", () => ({ getUserStore: () => ({ findById: async () => null }) }));

let user: ModerationUser | null = null;
let casResult = true;
const never = async (): Promise<never> => {
  throw new Error("unused");
};
const tx: AdminTx = {
  findReport: never,
  resolveReport: never,
  findActivity: never,
  cancelActivity: never,
  findUser: async () => user,
  setUserStatus: async () => casResult,
};
const store: AdminStore = {
  transaction: (fn) => fn(tx),
  listOpenReports: async () => [],
  getStats: async () => ({ totalUsers: 0, activitiesThisWeek: 0, openReports: 0, suspendedUsers: 0 }),
};
vi.mock("@/lib/services/admin-store", () => ({ getAdminStore: () => store }));

const ADMIN: CurrentUser = { id: "admin1", name: "Avery", email: "avery@northeastern.edu", role: "ADMIN" };

beforeEach(() => {
  user = { id: "u9", role: "USER", status: "ACTIVE" };
  casResult = true;
});
afterEach(() => vi.restoreAllMocks());

describe("setUserStatus audit trail (security, OWASP A09)", () => {
  it("logs which admin changed which user's status, with ids only", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await setUserStatus(ADMIN, "u9", { status: "SUSPENDED" });
    expect(info).toHaveBeenCalledWith("Admin changed user status", {
      adminId: "admin1",
      userId: "u9",
      from: "ACTIVE",
      to: "SUSPENDED",
    });
    expect(JSON.stringify(info.mock.calls)).not.toContain("northeastern.edu");
  });

  it("does not log when nothing changed", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await setUserStatus(ADMIN, "u9", { status: "ACTIVE" });
    expect(info).not.toHaveBeenCalled();
  });

  it("does not log when the compare-and-set failed", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    casResult = false;
    await expect(setUserStatus(ADMIN, "u9", { status: "SUSPENDED" })).rejects.toMatchObject({ status: 409 });
    expect(info).not.toHaveBeenCalled();
  });
});
