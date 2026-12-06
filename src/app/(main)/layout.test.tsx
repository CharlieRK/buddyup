import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MainLayout from "@/app/(main)/layout";
import { useToast } from "@/components/ui/Toast";

vi.mock("next/navigation", () => ({ usePathname: () => "/explore" }));
// The avatar is an async Server Component that reads the session; its own test covers it.
vi.mock("@/components/layout/UserAvatarLink", () => ({
  UserAvatarLink: () => (
    <a href="/profile" aria-label="Your profile">
      HL
    </a>
  ),
}));

// Next's generated LayoutProps requires `params`, even for a layout with no dynamic segment.
const params = Promise.resolve({});

function Probe() {
  const { show } = useToast();
  return (
    <button type="button" onClick={() => show("Activity posted")}>
      Show toast
    </button>
  );
}

describe("(main) layout", () => {
  it("renders its children inside the toast provider (US-04 AC4)", async () => {
    render(
      <MainLayout params={params}>
        <Probe />
      </MainLayout>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Show toast" }));
    expect(screen.getByRole("status")).toHaveTextContent("Activity posted");
  });

  it("keeps the toast when the page changes, so it survives the redirect (US-04 AC4)", async () => {
    const { rerender } = render(
      <MainLayout params={params}>
        <Probe />
      </MainLayout>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Show toast" }));

    rerender(
      <MainLayout params={params}>
        <p>Next page</p>
      </MainLayout>,
    );
    expect(screen.getByText("Next page")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Activity posted");
  });

  // This test used to assert there was no header, because TopNav had no issue yet. #46 is that issue.
  it("renders the TopNav above the page (#46 AC1)", () => {
    render(
      <MainLayout params={params}>
        <main>Page</main>
      </MainLayout>,
    );
    const banner = screen.getByRole("banner");
    expect(within(banner).getByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(banner.compareDocumentPosition(screen.getByRole("main"))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
