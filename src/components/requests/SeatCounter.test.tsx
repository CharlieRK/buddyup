import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SeatCounter } from "@/components/requests/SeatCounter";

describe("SeatCounter", () => {
  it("shows how many spots are taken, as text and as an accessible label (US-08 AC4)", () => {
    render(<SeatCounter capacity={6} spotsTaken={3} />);
    expect(screen.getByRole("img", { name: "3 of 6 spots taken" })).toBeInTheDocument();
    expect(screen.getByText("3 of 6 spots taken")).toBeInTheDocument();
    expect(screen.queryByText("Full")).not.toBeInTheDocument();
  });

  it("says 1 spot left in the singular when exactly one spot is free (US-08 AC4)", () => {
    render(<SeatCounter capacity={6} spotsTaken={5} />);
    expect(screen.getByText("1 spot left")).toBeInTheDocument();
    expect(screen.queryByText("1 spots left")).not.toBeInTheDocument();
  });

  it("says Full when every spot is taken (US-08 AC4)", () => {
    render(<SeatCounter capacity={4} spotsTaken={4} />);
    expect(screen.getByText("Full")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "4 of 4 spots taken" })).toBeInTheDocument();
  });

  it("still says Full if the count is above capacity, instead of a negative number (US-08 AC4)", () => {
    render(<SeatCounter capacity={4} spotsTaken={5} />);
    expect(screen.getByText("Full")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/-\d/);
  });
});
