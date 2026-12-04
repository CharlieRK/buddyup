import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import MyActivitiesPage from "@/app/(main)/me/activities/page";

// The content component suspends forever, so the Suspense fallback stays on screen.
vi.mock("@/app/(main)/me/activities/MyActivitiesContent", async () => {
  const { use } = await import("react");
  const never = new Promise<never>(() => {});
  return { MyActivitiesContent: () => use(never) };
});

describe("MyActivitiesPage", () => {
  it("renders exactly one h1 My activities inside main (US-07 AC5)", () => {
    render(<MyActivitiesPage searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("main")).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("My activities");
  });

  it("shows a loading status while the activities load (US-07 AC5)", () => {
    render(<MyActivitiesPage searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading your activities…");
  });
});
