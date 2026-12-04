import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ExploreFilters } from "@/components/activities/ExploreFilters";

const group = (name: string) => screen.getByRole("navigation", { name });

describe("ExploreFilters", () => {
  it("offers All and the seven categories as links (US-05 AC3)", () => {
    render(<ExploreFilters date="all" />);
    const names = within(group("Category"))
      .getAllByRole("link")
      .map((a) => a.textContent);
    expect(names).toEqual(["All", "Sports", "Study", "Food", "Arts & Culture", "Outdoors", "Gaming", "Other"]);
  });

  it("offers Today, This week and All upcoming (US-05 AC3)", () => {
    render(<ExploreFilters date="all" />);
    const names = within(group("When"))
      .getAllByRole("link")
      .map((a) => a.textContent);
    expect(names).toEqual(["Today", "This week", "All upcoming"]);
  });

  it("marks the current filters with aria-current (US-05 AC3)", () => {
    render(<ExploreFilters category="FOOD" date="week" />);
    expect(within(group("Category")).getByRole("link", { name: "Food" })).toHaveAttribute("aria-current", "page");
    expect(within(group("When")).getByRole("link", { name: "This week" })).toHaveAttribute("aria-current", "page");
    expect(within(group("Category")).getByRole("link", { name: "All" })).not.toHaveAttribute("aria-current");
  });

  it("keeps the other filter when one changes (US-05 AC3)", () => {
    render(<ExploreFilters category="FOOD" date="week" />);
    expect(within(group("Category")).getByRole("link", { name: "Study" })).toHaveAttribute(
      "href",
      "/explore?category=STUDY&date=week",
    );
    expect(within(group("When")).getByRole("link", { name: "Today" })).toHaveAttribute(
      "href",
      "/explore?category=FOOD&date=today",
    );
  });

  it("drops a filter that is back at its default (US-05 AC3)", () => {
    render(<ExploreFilters category="FOOD" date="week" />);
    expect(within(group("Category")).getByRole("link", { name: "All" })).toHaveAttribute("href", "/explore?date=week");
    expect(within(group("When")).getByRole("link", { name: "All upcoming" })).toHaveAttribute(
      "href",
      "/explore?category=FOOD",
    );
  });
});
