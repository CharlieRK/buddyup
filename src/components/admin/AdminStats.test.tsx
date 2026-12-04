import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdminStats } from "@/components/admin/AdminStats";

type Stats = Parameters<typeof AdminStats>[0]["stats"];

const STATS: Stats = { totalUsers: 1284, activitiesThisWeek: 37, openReports: 5, suspendedUsers: 2 };

describe("AdminStats (US-13 AC5)", () => {
  it.each(["Students", "Activities this week", "Open reports", "Suspended users"])(
    "shows the %s card (US-13 AC5)",
    (label) => {
      render(<AdminStats stats={STATS} />);
      expect(screen.getByText(label)).toBeInTheDocument();
    },
  );

  it("shows each number, formatted with thousands separators (US-13 AC5)", () => {
    render(<AdminStats stats={STATS} />);
    expect(screen.getByText("1,284")).toBeInTheDocument();
    expect(screen.getByText("37")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("shows zeros rather than hiding empty stats (US-13 AC5)", () => {
    render(<AdminStats stats={{ totalUsers: 0, activitiesThisWeek: 0, openReports: 0, suspendedUsers: 0 }} />);
    expect(screen.getAllByText("0")).toHaveLength(4);
  });

  it("does not render a heading per card, so the page keeps one h1 (accessibility)", () => {
    render(<AdminStats stats={STATS} />);
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });
});
