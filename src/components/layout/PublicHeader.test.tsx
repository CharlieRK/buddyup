import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { PublicHeader } from "@/components/layout/PublicHeader";

describe("PublicHeader", () => {
  it("links the logo home and offers Log in and Sign up (#54 AC2)", () => {
    render(<PublicHeader />);
    const header = within(screen.getByRole("banner"));
    expect(header.getByRole("link", { name: "BuddyUp" })).toHaveAttribute("href", "/");
    expect(header.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    expect(header.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/signup");
  });

  it("gives every link a visible focus ring and a 44px touch target (#54 AC4)", () => {
    render(<PublicHeader />);
    for (const link of screen.getAllByRole("link")) {
      expect(link.className).toContain("focus-visible:outline-2");
      expect(link.className).toContain("min-h-11");
    }
  });
});
