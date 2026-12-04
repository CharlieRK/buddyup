import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { TopNav } from "@/components/layout/TopNav";

vi.mock("next/navigation", () => ({ usePathname: () => "/explore" }));
// The real avatar is an async Server Component that reads the session; its own test covers it.
vi.mock("@/components/layout/UserAvatarLink", () => ({
  UserAvatarLink: () => (
    <a href="/profile" aria-label="Your profile">
      HL
    </a>
  ),
}));

describe("TopNav", () => {
  it("is a sticky 68px banner (#46 AC3)", () => {
    render(<TopNav />);
    const banner = screen.getByRole("banner");
    expect(banner.className).toContain("sticky");
    expect(banner.className).toContain("top-0");
    expect(banner.innerHTML).toContain("max-w-[1180px]");
    expect(banner.innerHTML).toContain("h-[68px]");
  });

  it("links the logo to Explore (#46 AC1)", () => {
    render(<TopNav />);
    const logo = within(screen.getByRole("banner")).getByRole("link", { name: "BuddyUp" });
    expect(logo).toHaveAttribute("href", "/explore");
  });

  it("has the main navigation, a Create activity button and the profile avatar (#46 AC1)", () => {
    render(<TopNav />);
    const banner = within(screen.getByRole("banner"));
    expect(banner.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(banner.getByRole("link", { name: "Create activity" })).toHaveAttribute("href", "/activities/new");
    expect(banner.getByRole("link", { name: "Your profile" })).toHaveAttribute("href", "/profile");
  });

  it("gives the logo and Create activity 44px targets and focus rings (#46 AC4, AC5)", () => {
    render(<TopNav />);
    const banner = within(screen.getByRole("banner"));
    for (const name of ["BuddyUp", "Create activity"]) {
      const link = banner.getByRole("link", { name });
      expect(link.className).toContain("min-h-11");
      expect(link.className).toContain("focus-visible:");
    }
  });
});
