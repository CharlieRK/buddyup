import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { TopNav } from "@/components/layout/TopNav";

// Under Cache Components, usePathname() suspends while a route with an unknown dynamic param
// (e.g. /activities/[id]/requests) is prerendered. A promise that never settles stands in for that.
vi.mock("next/navigation", () => ({
  usePathname: () => {
    throw new Promise(() => {});
  },
}));
vi.mock("@/components/layout/UserAvatarLink", () => ({
  UserAvatarLink: () => (
    <a href="/profile" aria-label="Your profile">
      HL
    </a>
  ),
}));

describe("TopNav while the pathname is not known yet (prerender)", () => {
  it("still renders the banner and both links, with no current page (#46 AC1)", async () => {
    render(<TopNav />);

    const banner = await screen.findByRole("banner");
    const nav = within(banner).getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Explore" })).toHaveAttribute("href", "/explore");
    expect(within(nav).getByRole("link", { name: "My activities" })).toHaveAttribute("href", "/me/activities");
    expect(within(nav).queryByRole("link", { current: "page" })).not.toBeInTheDocument();
  });
});
