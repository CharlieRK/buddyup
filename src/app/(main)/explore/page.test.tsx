import { use } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ExplorePage from "@/app/(main)/explore/page";
import { requirePageUser } from "@/lib/auth/page-auth";

// The content reads the session and the database at request time; here it never resolves, so the
// test sees the static shell and the Suspense fallback (Cache Components).
const pending = new Promise<never>(() => {});
vi.mock("@/app/(main)/explore/ExploreContent", () => ({
  ExploreContent: function PendingContent() {
    use(pending);
    return null;
  },
}));
vi.mock("@/lib/auth/page-auth", () => ({ requirePageUser: vi.fn(() => pending) }));

describe("/explore page", () => {
  it("renders one h1 'Explore' in a main landmark (US-05)", () => {
    render(<ExplorePage params={Promise.resolve({})} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("main")).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Explore");
  });

  it("reads the session and the feed behind its own Suspense boundary (Cache Components)", () => {
    render(<ExplorePage params={Promise.resolve({})} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading activities…");
    expect(vi.mocked(requirePageUser)).not.toHaveBeenCalled();
  });
});
