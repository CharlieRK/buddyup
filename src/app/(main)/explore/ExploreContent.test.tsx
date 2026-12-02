import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ExploreContent } from "@/app/(main)/explore/ExploreContent";
import { requirePageUser } from "@/lib/auth/page-auth";
import { listUpcomingActivities, type FeedActivity } from "@/lib/services/activities";

vi.mock("@/lib/auth/page-auth", () => ({ requirePageUser: vi.fn() }));
vi.mock("@/lib/services/activities", () => ({ listUpcomingActivities: vi.fn() }));

const feed = (id: string, title: string): FeedActivity => ({
  id,
  title,
  category: "SPORTS",
  startTime: new Date(Date.now() + 3 * 3600_000),
  location: "Marino Center",
  hostName: "Kevin Park",
  capacity: 6,
  memberCount: 2,
  spotsLeft: 4,
  viewer: null,
});

const renderContent = async (searchParams: Record<string, string | string[] | undefined> = {}) =>
  render(await ExploreContent({ searchParams: Promise.resolve(searchParams) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requirePageUser).mockResolvedValue({ id: "me", name: "Me", email: "me@northeastern.edu", role: "USER" });
  vi.mocked(listUpcomingActivities).mockResolvedValue([feed("a", "Pickup basketball"), feed("b", "Ramen night")]);
});

describe("ExploreContent", () => {
  it("requires a signed-in user and returns to Explore after log in (not signed in)", async () => {
    await renderContent();
    expect(requirePageUser).toHaveBeenCalledWith("/explore");
  });

  it("sends a signed-out visitor away before loading the feed (not signed in)", async () => {
    vi.mocked(requirePageUser).mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(ExploreContent({ searchParams: Promise.resolve({}) })).rejects.toThrow("NEXT_REDIRECT");
    expect(listUpcomingActivities).not.toHaveBeenCalled();
  });

  it("lists upcoming activities in the order the service returns them (US-05 AC1)", async () => {
    await renderContent();
    const cards = within(screen.getByRole("list", { name: "Activities" })).getAllByRole("listitem");
    expect(cards.map((c) => within(c).getByRole("link").getAttribute("href"))).toEqual([
      "/activities/a",
      "/activities/b",
    ]);
    expect(screen.getByText("2 activities coming up")).toBeInTheDocument();
  });

  it("passes the URL filters to the service (US-05 AC3)", async () => {
    await renderContent({ category: "FOOD", date: "today" });
    expect(listUpcomingActivities).toHaveBeenCalledWith({ viewerId: "me", category: "FOOD", date: "today" });
    expect(within(screen.getByRole("navigation", { name: "Category" })).getByRole("link", { name: "Food" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("falls back to all upcoming activities for unknown filters (US-05 AC3)", async () => {
    await renderContent({ category: "PARTY", date: "month" });
    expect(listUpcomingActivities).toHaveBeenCalledWith({ viewerId: "me", date: "all" });
  });

  it("shows an empty state that invites creating an activity (US-05 AC4)", async () => {
    vi.mocked(listUpcomingActivities).mockResolvedValue([]);
    await renderContent({ category: "GAMING" });
    expect(screen.getByText("Nothing here yet. Start one and others can join you.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create activity" })).toHaveAttribute("href", "/activities/new");
    expect(screen.queryByRole("list", { name: "Activities" })).not.toBeInTheDocument();
  });

  it("says 1 activity in the singular (US-05 AC1)", async () => {
    vi.mocked(listUpcomingActivities).mockResolvedValue([feed("a", "Pickup basketball")]);
    await renderContent();
    expect(screen.getByText("1 activity coming up")).toBeInTheDocument();
  });
});
