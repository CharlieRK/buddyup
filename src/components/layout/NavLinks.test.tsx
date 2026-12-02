import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { NavLinks, currentSection } from "@/components/layout/NavLinks";

vi.mock("next/navigation", () => ({ usePathname: vi.fn() }));

function renderAt(pathname: string) {
  vi.mocked(usePathname).mockReturnValue(pathname);
  render(<NavLinks />);
}

describe("currentSection", () => {
  it.each([
    ["/explore", "explore"],
    ["/activities/act_1", "explore"],
    ["/me/activities", "mine"],
    ["/activities/act_1/requests", "mine"],
    ["/activities/new", null],
    ["/profile", null],
  ] as const)("maps %s to %s (#46 AC2)", (pathname, section) => {
    expect(currentSection(pathname)).toBe(section);
  });
});

describe("NavLinks", () => {
  beforeEach(() => vi.mocked(usePathname).mockReset());

  it("renders a Main navigation with Explore and My activities (#46 AC1)", () => {
    renderAt("/profile");
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore" })).toHaveAttribute("href", "/explore");
    expect(screen.getByRole("link", { name: "My activities" })).toHaveAttribute(
      "href",
      "/me/activities",
    );
  });

  it("marks Explore as the current page on Explore and activity detail (#46 AC2)", () => {
    renderAt("/activities/act_1");
    expect(screen.getByRole("link", { name: "Explore" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "My activities" })).not.toHaveAttribute("aria-current");
  });

  it("marks My activities as the current page on My activities (#46 AC2)", () => {
    renderAt("/me/activities");
    expect(screen.getByRole("link", { name: "My activities" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Explore" })).not.toHaveAttribute("aria-current");
  });

  it("marks neither link on Create activity (#46 AC2)", () => {
    renderAt("/activities/new");
    for (const name of ["Explore", "My activities"]) {
      expect(screen.getByRole("link", { name })).not.toHaveAttribute("aria-current");
    }
  });

  it("gives every link a 44px target and a focus ring (#46 AC4, AC5)", () => {
    renderAt("/explore");
    for (const link of screen.getAllByRole("link")) {
      expect(link.className).toContain("min-h-11");
      expect(link.className).toContain("focus-visible:");
    }
  });
});
