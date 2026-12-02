import { use } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ActivityDetailPage from "@/app/(main)/activities/[id]/page";
import { requirePageUser } from "@/lib/auth/page-auth";

const pending = new Promise<never>(() => {});
vi.mock("@/app/(main)/activities/[id]/ActivityDetailContent", () => ({
  ActivityDetailContent: function PendingContent() {
    use(pending);
    return null;
  },
}));
vi.mock("@/lib/auth/page-auth", () => ({ requirePageUser: vi.fn(() => pending) }));

describe("/activities/[id] page", () => {
  it("renders a Back to Explore link in a main landmark as its static shell (US-06)", () => {
    render(<ActivityDetailPage params={Promise.resolve({ id: "act-1" })} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Explore" })).toHaveAttribute("href", "/explore");
  });

  it("reads the session and the activity behind its own Suspense boundary (Cache Components)", () => {
    render(<ActivityDetailPage params={Promise.resolve({ id: "act-1" })} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading activity…");
    expect(vi.mocked(requirePageUser)).not.toHaveBeenCalled();
  });
});
