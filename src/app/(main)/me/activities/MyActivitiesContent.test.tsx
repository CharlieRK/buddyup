import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { CurrentUser } from "@/lib/auth/session";
import type { MyActivityItem } from "@/lib/services/join-request-store";
import type * as Service from "@/lib/services/join-requests";
import { MyActivitiesContent } from "@/app/(main)/me/activities/MyActivitiesContent";

const requirePageUser = vi.fn<(callbackPath?: string) => Promise<CurrentUser>>();
const listMyRequests = vi.fn<typeof Service.listMyRequests>();
const refresh = vi.fn();

vi.mock("@/lib/auth/page-auth", () => ({
  requirePageUser: (callbackPath?: string) => requirePageUser(callbackPath),
}));
vi.mock("@/lib/services/join-requests", () => ({
  listMyRequests: (...args: Parameters<typeof Service.listMyRequests>) => listMyRequests(...args),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/requests/client", () => ({
  sendJoinRequest: vi.fn(),
  withdrawJoinRequest: vi.fn(),
}));

const USER: CurrentUser = { id: "u1", name: "Ada", email: "ada@northeastern.edu", role: "USER" };
const HOSTING_TEXT =
  "Hosting isn't available yet. Your hosted activities will appear here once activities are connected.";
const EMPTY_TEXT = "Nothing here yet. Start one and others can join you.";

function makeItem(id: string, status: "PENDING" | "APPROVED", title: string): MyActivityItem {
  return {
    request: { id: `r-${id}`, userId: "u1", status },
    activity: {
      id,
      title,
      category: "STUDY",
      startTime: new Date("2026-12-05T14:00:00.000Z"),
      location: "Snell Library",
      status: "OPEN",
      capacity: 4,
      approvedCount: 1,
      hostName: "Hana",
    },
  };
}

const joined = [makeItem("a1", "APPROVED", "Study group"), makeItem("a2", "APPROVED", "Board games")];
const requested = [makeItem("a3", "PENDING", "Pickup soccer")];

async function renderTab(tab?: string | string[]) {
  const searchParams = Promise.resolve(tab === undefined ? {} : { tab });
  render(await MyActivitiesContent({ searchParams }));
}

beforeEach(() => {
  requirePageUser.mockReset();
  listMyRequests.mockReset();
  refresh.mockReset();
  requirePageUser.mockResolvedValue(USER);
  listMyRequests.mockResolvedValue({ joined, requested });
});

describe("MyActivitiesContent", () => {
  it("requires a signed-in user for /me/activities before loading anything (US-07 AC5)", async () => {
    await renderTab();
    expect(requirePageUser).toHaveBeenCalledWith("/me/activities");
    expect(listMyRequests).toHaveBeenCalledWith(USER);
  });

  it("rejects with the redirect error and loads nothing when signed out (security)", async () => {
    const redirectError = new Error("NEXT_REDIRECT");
    requirePageUser.mockRejectedValue(redirectError);
    await expect(MyActivitiesContent({ searchParams: Promise.resolve({}) })).rejects.toBe(redirectError);
    expect(listMyRequests).not.toHaveBeenCalled();
  });

  it("renders a navigation with Hosting, Joined and Requested links in order (US-07 AC5)", async () => {
    await renderTab();
    const nav = screen.getByRole("navigation", { name: "My activities views" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Hosting", "Joined (2)", "Requested (1)"]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/me/activities?tab=hosting",
      "/me/activities?tab=joined",
      "/me/activities?tab=requested",
    ]);
  });

  it.each([
    [undefined, "Joined (2)"],
    ["nonsense", "Joined (2)"],
    ["joined", "Joined (2)"],
    ["requested", "Requested (1)"],
    ["hosting", "Hosting"],
  ])("marks the active tab with aria-current for tab=%s (US-07 AC5)", async (tab, active) => {
    await renderTab(tab);
    const nav = screen.getByRole("navigation", { name: "My activities views" });
    const current = within(nav)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual([active]);
  });

  it("lists the approved activities on the Joined tab with the Joined flag (US-07 AC5)", async () => {
    await renderTab("joined");
    expect(screen.getByRole("link", { name: "Study group" })).toHaveAttribute("href", "/activities/a1");
    expect(screen.getByRole("link", { name: "Board games" })).toHaveAttribute("href", "/activities/a2");
    expect(screen.getAllByText("Joined")).toHaveLength(2);
    expect(screen.queryByRole("link", { name: "Pickup soccer" })).not.toBeInTheDocument();
  });

  it("shows Joined by default when the tab is missing (US-07 AC5)", async () => {
    await renderTab();
    expect(screen.getByRole("link", { name: "Study group" })).toBeInTheDocument();
  });

  it("lists the pending requests on the Requested tab with a withdraw action (US-07 AC5)", async () => {
    await renderTab("requested");
    expect(screen.getByRole("link", { name: "Pickup soccer" })).toHaveAttribute("href", "/activities/a3");
    expect(screen.getAllByText("Requested")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Withdraw request for Pickup soccer" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Study group" })).not.toBeInTheDocument();
  });

  it("offers no withdraw action on the Joined tab (US-07 AC4)", async () => {
    await renderTab("joined");
    expect(screen.queryByRole("button", { name: /Withdraw request/ })).not.toBeInTheDocument();
  });

  it("says hosting is not available yet and fakes no data on the Hosting tab (US-07 AC5)", async () => {
    await renderTab("hosting");
    expect(screen.getByText(HOSTING_TEXT)).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TEXT)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Study group" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Pickup soccer" })).not.toBeInTheDocument();
  });

  it.each(["joined", "requested"])("shows the empty state for an empty %s list (US-07 AC5)", async (tab) => {
    listMyRequests.mockResolvedValue({ joined: [], requested: [] });
    await renderTab(tab);
    expect(screen.getByText(EMPTY_TEXT)).toBeInTheDocument();
  });

  it("shows only what listMyRequests returned (security)", async () => {
    listMyRequests.mockResolvedValue({ joined: [joined[0] as MyActivityItem], requested: [] });
    await renderTab("joined");
    expect(screen.getAllByText("Joined")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Board games" })).not.toBeInTheDocument();
  });

  it("shows a safe alert without the original error text when loading fails (security)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    listMyRequests.mockRejectedValue(new Error("postgres://secret@host exploded"));
    await renderTab("joined");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("We couldn't load your activities. Try again.");
    expect(alert.textContent).not.toContain("secret");
    expect(alert.textContent).not.toContain("exploded");
    expect(document.body.textContent).not.toContain("exploded");
  });
});
