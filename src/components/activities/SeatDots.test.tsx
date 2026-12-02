import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SeatDots } from "@/components/activities/SeatDots";

describe("SeatDots", () => {
  it("renders one dot per spot with a text label (US-04 AC5)", () => {
    render(<SeatDots total={4} taken={1} />);
    const dots = screen.getByRole("img", { name: "1 of 4 spots taken" });
    expect(dots.children).toHaveLength(4);
  });

  it("marks taken and open seats (US-04 AC5)", () => {
    render(<SeatDots total={3} taken={2} />);
    const seats = Array.from(screen.getByRole("img", { name: "2 of 3 spots taken" }).children);
    expect(seats.map((seat) => seat.getAttribute("data-seat"))).toEqual(["taken", "taken", "open"]);
  });

  it("shows the viewer's own seat first, in its own state (US-04 AC5)", () => {
    render(<SeatDots total={4} taken={1} mine />);
    const seats = Array.from(screen.getByRole("img", { name: "1 of 4 spots taken" }).children);
    expect(seats.map((seat) => seat.getAttribute("data-seat"))).toEqual([
      "mine",
      "open",
      "open",
      "open",
    ]);
  });
});
