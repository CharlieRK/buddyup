import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SeatDots } from "@/components/activities/SeatDots";

describe("SeatDots, large variant", () => {
  it("shows each member's initials in a 50px avatar (US-06 AC1)", () => {
    render(<SeatDots size="lg" total={6} taken={2} names={["Kevin Park", "Leo Martins"]} />);
    expect(screen.getByText("KP")).toHaveClass("size-[50px]");
    expect(screen.getByText("LM")).toBeInTheDocument();
  });

  it("marks open seats with a plus and keeps the spoken summary (US-06 AC1)", () => {
    const { container } = render(<SeatDots size="lg" total={6} taken={2} names={["Kevin Park", "Leo Martins"]} />);
    expect(screen.getByRole("img", { name: "2 of 6 spots taken" })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-seat="open"]')).toHaveLength(4);
    expect(container.querySelector('[data-seat="open"]')).toHaveTextContent("+");
  });

  it("keeps the small dots by default (US-05)", () => {
    const { container } = render(<SeatDots total={4} taken={1} />);
    expect(container.querySelector('[data-seat="taken"]')).toHaveClass("size-3");
  });
});
