import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MainLayout from "@/app/(main)/layout";
import { useToast } from "@/components/ui/Toast";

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

  it("renders no header: TopNav has no issue yet (scope)", () => {
    render(
      <MainLayout params={params}>
        <p>Page</p>
      </MainLayout>,
    );
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
});
