import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ActivityPreviewCard } from "@/components/activities/ActivityPreviewCard";

const base = {
  category: "SPORTS" as const,
  title: "",
  startTime: null,
  location: "",
  capacity: 4,
};

function card() {
  return screen.getByRole("region", { name: "Preview of your card" });
}

describe("ActivityPreviewCard", () => {
  it("shows placeholders until the host fills the form (US-04 AC1)", () => {
    render(<ActivityPreviewCard {...base} />);
    expect(within(card()).getByText("Your activity title")).toBeInTheDocument();
    expect(within(card()).getByText("Where you'll meet")).toBeInTheDocument();
    expect(within(card()).getByText("Pick a date")).toBeInTheDocument();
    expect(within(card()).getByText("Hosted by you")).toBeInTheDocument();
  });

  it("shows the category label, title, location and time (US-04 AC1)", () => {
    render(
      <ActivityPreviewCard
        category="FOOD"
        title="Ramen run"
        location="Huntington Ave"
        capacity={4}
        startTime={new Date(2030, 0, 5, 18, 0)}
      />,
    );
    expect(within(card()).getByText("Food")).toBeInTheDocument();
    expect(within(card()).getByText("Ramen run")).toBeInTheDocument();
    expect(within(card()).getByText("Huntington Ave")).toBeInTheDocument();
    expect(within(card()).getByText(/Jan 5.*6:00\sPM/)).toBeInTheDocument();
    expect(within(card()).queryByText("Pick a date")).not.toBeInTheDocument();
  });

  it("counts the host as the first member: spots left = capacity − 1 (US-04 AC5)", () => {
    render(<ActivityPreviewCard {...base} capacity={6} />);
    expect(within(card()).getByText("5 spots left")).toBeInTheDocument();
    expect(within(card()).getByRole("img", { name: "1 of 6 spots taken" })).toBeInTheDocument();
  });

  it("uses the sun badge when exactly one spot is left (US-04 AC5)", () => {
    render(<ActivityPreviewCard {...base} capacity={2} />);
    expect(within(card()).getByText("1 spot left")).toHaveClass("bg-sun");
  });

  it("shows the host's own seat in the sun state (US-04 AC5)", () => {
    render(<ActivityPreviewCard {...base} />);
    const seats = Array.from(within(card()).getByRole("img").children);
    expect(seats[0]).toHaveAttribute("data-seat", "mine");
  });
});
