import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { MyActivityItem } from "@/lib/services/join-request-store";
import { MyActivityCard } from "@/components/requests/MyActivityCard";

function makeItem(activity: Partial<MyActivityItem["activity"]> = {}): MyActivityItem {
  return {
    request: { id: "r1", userId: "u1", status: "APPROVED" },
    activity: {
      id: "act1",
      title: "Pickup soccer",
      category: "SPORTS",
      // 14:00 UTC is 9:00 AM in Boston in December (EST).
      startTime: new Date("2026-12-05T14:00:00.000Z"),
      location: "Carter Playground",
      status: "OPEN",
      capacity: 4,
      approvedCount: 1,
      hostName: "Hana",
      ...activity,
    },
  };
}

describe("MyActivityCard", () => {
  it("shows the Joined flag (US-07 AC5)", () => {
    render(<MyActivityCard item={makeItem()} flag="Joined" />);
    expect(screen.getByText("Joined")).toBeInTheDocument();
  });

  it("shows the Requested flag (US-07 AC5)", () => {
    render(<MyActivityCard item={makeItem()} flag="Requested" />);
    expect(screen.getByText("Requested")).toBeInTheDocument();
  });

  it("links the title to the activity detail page (US-07 AC5)", () => {
    render(<MyActivityCard item={makeItem()} flag="Joined" />);
    expect(screen.getByRole("link", { name: "Pickup soccer" })).toHaveAttribute("href", "/activities/act1");
  });

  it("shows the start time in Boston time with a short weekday (US-07 AC5)", () => {
    render(<MyActivityCard item={makeItem()} flag="Joined" />);
    // Newer ICU versions put a narrow no-break space before AM, so match any whitespace.
    expect(screen.getByText(/Sat, Dec 5, 9:00\sAM/)).toBeInTheDocument();
  });

  it("shows the location and the host (US-07 AC5)", () => {
    render(<MyActivityCard item={makeItem()} flag="Joined" />);
    expect(screen.getByText("Carter Playground")).toBeInTheDocument();
    expect(screen.getByText("Hosted by Hana")).toBeInTheDocument();
  });

  it.each([
    ["SPORTS", "Sports"],
    ["STUDY", "Study"],
    ["FOOD", "Food"],
    ["ARTS_CULTURE", "Arts & culture"],
    ["OUTDOORS", "Outdoors"],
    ["GAMING", "Gaming"],
    ["OTHER", "Other"],
  ])("humanizes the category %s as %s (US-07 AC5)", (category, label) => {
    render(<MyActivityCard item={makeItem({ category })} flag="Joined" />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it.each([
    { capacity: 4, approvedCount: 1, text: "2 spots left" },
    { capacity: 4, approvedCount: 0, text: "3 spots left" },
    { capacity: 4, approvedCount: 2, text: "1 spot left" },
    { capacity: 4, approvedCount: 3, text: "Full" },
    { capacity: 2, approvedCount: 1, text: "Full" },
    { capacity: 2, approvedCount: 5, text: "Full" },
  ])(
    "shows $text for capacity $capacity with $approvedCount approved (US-07 AC5)",
    ({ capacity, approvedCount, text }) => {
      render(<MyActivityCard item={makeItem({ capacity, approvedCount })} flag="Joined" />);
      expect(screen.getByText(text)).toBeInTheDocument();
    },
  );

  it("shows Cancelled instead of the spots text for a cancelled activity (US-07 AC2)", () => {
    render(<MyActivityCard item={makeItem({ status: "CANCELLED" })} flag="Requested" />);
    expect(screen.getByText("Cancelled")).toBeInTheDocument();
    expect(screen.queryByText(/spots? left/)).not.toBeInTheDocument();
  });

  it("shows Ended instead of the spots text for a completed activity (US-07 AC5)", () => {
    render(<MyActivityCard item={makeItem({ status: "COMPLETED" })} flag="Joined" />);
    expect(screen.getByText("Ended")).toBeInTheDocument();
    expect(screen.queryByText(/spots? left/)).not.toBeInTheDocument();
  });

  it("renders the action when given (US-07 AC4)", () => {
    render(<MyActivityCard item={makeItem()} flag="Requested" action={<button>Do it</button>} />);
    expect(screen.getByRole("button", { name: "Do it" })).toBeInTheDocument();
  });

  it("renders no buttons when there is no action (US-07 AC5)", () => {
    render(<MyActivityCard item={makeItem()} flag="Joined" />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});
