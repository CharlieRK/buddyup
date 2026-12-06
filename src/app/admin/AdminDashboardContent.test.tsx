import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { CurrentUser } from "@/lib/auth/session";
import type * as Service from "@/lib/services/admin";
import { AdminDashboardContent } from "@/app/admin/AdminDashboardContent";

const requirePageUser = vi.fn<(callbackPath?: string) => Promise<CurrentUser>>();
const listOpenReports = vi.fn<typeof Service.listOpenReports>();
const getAdminStats = vi.fn<typeof Service.getAdminStats>();

vi.mock("@/lib/auth/page-auth", () => ({
  requirePageUser: (callbackPath?: string) => requirePageUser(callbackPath),
}));
vi.mock("@/lib/services/admin", () => ({
  listOpenReports: (...args: Parameters<typeof Service.listOpenReports>) => listOpenReports(...args),
  getAdminStats: (...args: Parameters<typeof Service.getAdminStats>) => getAdminStats(...args),
}));
vi.mock("@/lib/admin/client", () => ({ resolveReportRequest: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

const ADMIN: CurrentUser = { id: "admin1", name: "Avery", email: "avery@northeastern.edu", role: "ADMIN" };
const STUDENT: CurrentUser = { id: "u1", name: "Sam", email: "sam@northeastern.edu", role: "USER" };

const REPORTS: Awaited<ReturnType<typeof Service.listOpenReports>> = [
  {
    id: "rep1",
    targetType: "ACTIVITY",
    targetId: "act1",
    target: { label: "Pickup soccer", removed: false },
    reason: "SPAM",
    details: "Posts ads",
    reporter: { id: "u2", name: "Ada Lovelace" },
    createdAt: "2026-11-30T12:00:00.000Z",
  },
];

async function renderContent() {
  render(await AdminDashboardContent());
}

beforeEach(() => {
  requirePageUser.mockReset();
  listOpenReports.mockReset();
  getAdminStats.mockReset();
  requirePageUser.mockResolvedValue(ADMIN);
  listOpenReports.mockResolvedValue(REPORTS);
  getAdminStats.mockResolvedValue({ totalUsers: 1284, activitiesThisWeek: 37, openReports: 1, suspendedUsers: 2 });
});

afterEach(() => vi.restoreAllMocks());

describe("AdminDashboardContent: access (US-13 AC1)", () => {
  it("requires a signed-in user with /admin as the callback (US-13 AC1)", async () => {
    await renderContent();
    expect(requirePageUser).toHaveBeenCalledWith("/admin");
  });

  it("rejects with the redirect error and loads nothing when signed out (US-13 AC1)", async () => {
    const redirectError = new Error("NEXT_REDIRECT");
    requirePageUser.mockRejectedValue(redirectError);
    await expect(AdminDashboardContent()).rejects.toBe(redirectError);
    expect(listOpenReports).not.toHaveBeenCalled();
    expect(getAdminStats).not.toHaveBeenCalled();
  });

  it("shows a 403 page to a USER and never calls the admin service (US-13 AC1)", async () => {
    requirePageUser.mockResolvedValue(STUDENT);
    await renderContent();
    expect(screen.getByRole("heading", { name: "You don't have access to this page" })).toBeInTheDocument();
    expect(document.body.textContent).toContain("403");
    expect(listOpenReports).not.toHaveBeenCalled();
    expect(getAdminStats).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Moderation" })).not.toBeInTheDocument();
    expect(screen.queryByText("Pickup soccer", { exact: false })).not.toBeInTheDocument();
  });
});

describe("AdminDashboardContent: dashboard (US-13 AC2, AC5)", () => {
  it("shows the Moderation h1 and a Reports h2 (US-13 AC2)", async () => {
    await renderContent();
    expect(screen.getByRole("heading", { level: 1, name: "Moderation" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Reports" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("loads the reports and stats for the signed-in admin (US-13 AC2, AC5)", async () => {
    await renderContent();
    expect(listOpenReports).toHaveBeenCalledWith(ADMIN);
    expect(getAdminStats.mock.calls[0]?.[0]).toEqual(ADMIN);
  });

  it("shows total users, activities this week, open reports and suspended users (US-13 AC5)", async () => {
    await renderContent();
    for (const label of ["Students", "Activities this week", "Open reports", "Suspended users"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText("1,284")).toBeInTheDocument();
    expect(screen.getByText("37")).toBeInTheDocument();
  });

  it("lists open reports with target, reason, reporter and actions (US-13 AC2, AC3)", async () => {
    await renderContent();
    const row = screen.getByRole("row", { name: /Pickup soccer/ });
    expect(within(row).getByText("Spam")).toBeInTheDocument();
    expect(within(row).getByText("Ada Lovelace")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Dismiss" })).toBeEnabled();
    expect(within(row).getByRole("button", { name: "Remove activity" })).toBeEnabled();
  });

  it("shows a safe alert without error details when loading fails (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    listOpenReports.mockRejectedValue(new Error("postgres://secret@host exploded"));
    await renderContent();
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load the moderation data. Try again.");
    expect(document.body.textContent).not.toContain("secret");
    expect(document.body.textContent).not.toContain("exploded");
  });

  it("shows the same safe alert when the stats fail (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getAdminStats.mockRejectedValue(new Error("Admin store is not configured"));
    await renderContent();
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load the moderation data. Try again.");
    expect(document.body.textContent).not.toContain("not configured");
  });
});
