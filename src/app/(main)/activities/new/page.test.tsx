import { use } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import NewActivityPage from "@/app/(main)/activities/new/page";
import { requirePageUser } from "@/lib/auth/page-auth";

// The content reads the session at request time; here it never resolves, so the test sees exactly
// what the page shows before that: its static shell and the Suspense fallback.
const pending = new Promise<never>(() => {});
vi.mock("@/app/(main)/activities/new/NewActivityContent", () => ({
  NewActivityContent: function PendingContent() {
    use(pending);
    return null;
  },
}));

// The page itself must not read the session; only NewActivityContent does.
vi.mock("@/lib/auth/page-auth", () => ({ requirePageUser: vi.fn(() => pending) }));

describe("/activities/new page", () => {
  it("renders one h1 'Create activity' with a subtitle in a main landmark (US-04 AC1)", () => {
    render(<NewActivityPage />);
    expect(screen.getByRole("main")).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Create activity");
    expect(screen.getByText("Takes about a minute. You can edit it later.")).toBeInTheDocument();
  });

  // Found with the Playwright MCP console in HW5: the session was read outside the page's own
  // <Suspense>, which blocks instant client navigation under Cache Components.
  it("keeps the session read behind its own Suspense boundary, with a loading status (Cache Components)", () => {
    render(<NewActivityPage />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading the form…");
    expect(screen.queryByRole("button", { name: "Post activity" })).not.toBeInTheDocument();
    expect(vi.mocked(requirePageUser)).not.toHaveBeenCalled();
  });
});
