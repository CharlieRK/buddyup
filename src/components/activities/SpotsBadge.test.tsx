import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SpotsBadge } from "@/components/activities/SpotsBadge";

describe("SpotsBadge", () => {
  it("says how many spots are left (US-05 AC2)", () => {
    render(<SpotsBadge spotsLeft={4} />);
    expect(screen.getByText("4 spots left")).toBeInTheDocument();
  });

  it("highlights the last spot in sun (US-05 AC2)", () => {
    render(<SpotsBadge spotsLeft={1} />);
    expect(screen.getByText("1 spot left")).toHaveClass("bg-sun", "text-sun-ink");
  });

  it("says Full in muted text when no spots are left (US-05 AC2)", () => {
    render(<SpotsBadge spotsLeft={0} />);
    expect(screen.getByText("Full")).toHaveClass("text-muted");
  });
});
