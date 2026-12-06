import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ActivityCard } from "@/components/activities/ActivityCard";
import type { FeedActivity } from "@/lib/services/activities";

const now = new Date("2026-12-02T15:00:00Z"); // Wed 10:00 AM on campus

const activity = (overrides: Partial<FeedActivity> = {}): FeedActivity => ({
  id: "act-1",
  title: "Pickup basketball, 3 on 3",
  category: "SPORTS",
  startTime: new Date("2026-12-02T21:00:00Z"),
  location: "Rec center, court 2",
  hostName: "Kevin Park",
  capacity: 6,
  memberCount: 2,
  spotsLeft: 4,
  viewer: null,
  ...overrides,
});

describe("ActivityCard", () => {
  it("is one link to the activity's detail page, named by its title (US-05 AC2)", () => {
    render(<ActivityCard activity={activity()} now={now} />);
    const link = screen.getByRole("link", { name: /Pickup basketball, 3 on 3/ });
    expect(link).toHaveAttribute("href", "/activities/act-1");
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("shows category, time, location, host and spots left (US-05 AC2)", () => {
    render(<ActivityCard activity={activity()} now={now} />);
    const card = screen.getByRole("link");
    expect(within(card).getByText("Sports")).toBeInTheDocument();
    expect(within(card).getByText("Today, 4:00 PM")).toBeInTheDocument();
    expect(within(card).getByText("Rec center, court 2")).toBeInTheDocument();
    expect(within(card).getByText("Hosted by Kevin Park")).toBeInTheDocument();
    expect(within(card).getByRole("img", { name: "2 of 6 spots taken" })).toBeInTheDocument();
    expect(within(card).getByText("4 spots left")).toBeInTheDocument();
  });

  it("shows the viewer's flag instead of the time, and moves the time next to the place (US-05 AC2)", () => {
    render(<ActivityCard activity={activity({ viewer: "REQUESTED" })} now={now} />);
    expect(screen.getByText("Requested")).toBeInTheDocument();
    expect(screen.getByText("Today, 4:00 PM, Rec center, court 2")).toBeInTheDocument();
  });

  it("says Hosting and Hosted by you for the viewer's own activity (US-05 AC2)", () => {
    render(<ActivityCard activity={activity({ viewer: "HOSTING" })} now={now} />);
    expect(screen.getByText("Hosting")).toBeInTheDocument();
    expect(screen.getByText("Hosted by you")).toBeInTheDocument();
  });

  it("says Joined for an activity the viewer is in (US-05 AC2)", () => {
    render(<ActivityCard activity={activity({ viewer: "JOINED" })} now={now} />);
    expect(screen.getByText("Joined")).toBeInTheDocument();
  });
});
