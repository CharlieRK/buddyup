import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { HeroSeatGrid } from "@/components/landing/HeroSeatGrid";

describe("HeroSeatGrid", () => {
  it("draws the mockup's 18 seats: taken, yours and open (#54 AC1)", () => {
    const { container } = render(<HeroSeatGrid />);
    const seats = [...container.querySelectorAll("[data-seat]")].map((seat) => seat.getAttribute("data-seat"));
    // prettier-ignore
    expect(seats).toEqual([
      "taken", "taken", "you", "taken", "open", "open",
      "taken", "taken", "open", "taken", "open", "open",
      "you", "taken", "taken", "open", "open", "open",
    ]);
  });

  it("hides the dots from screen readers and explains them in visible text (#54 AC4)", () => {
    const { container } = render(<HeroSeatGrid />);
    const grid = container.querySelector("[data-seat]")?.parentElement;
    expect(grid).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Every dot is a seat. Blue is taken, yellow is you.")).toBeVisible();
  });

  it("doesn't claim live numbers it doesn't have", () => {
    render(<HeroSeatGrid />);
    expect(screen.getByText("Every dot is a seat. Blue is taken, yellow is you.")).toBeInTheDocument();
    expect(screen.queryByText(/live/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+ students/)).not.toBeInTheDocument();
  });

  it("only animates the seats when motion is allowed (AGENTS.md §7)", () => {
    const { container } = render(<HeroSeatGrid />);
    const filled = container.querySelectorAll("[data-seat='taken'], [data-seat='you']");
    expect(filled).toHaveLength(10);
    for (const seat of filled) {
      expect(seat.className).toContain("motion-safe:");
    }
  });
});
