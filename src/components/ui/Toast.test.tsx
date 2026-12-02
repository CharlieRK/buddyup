import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider, useToast } from "@/components/ui/Toast";

function Probe() {
  const { show } = useToast();
  return (
    <button type="button" onClick={() => show("Activity posted")}>
      Show toast
    </button>
  );
}

afterEach(() => vi.useRealTimers());

describe("Toast", () => {
  it("shows the message in a status region (US-04 AC4)", async () => {
    render(
      <ToastProvider>
        <Probe />
      </ToastProvider>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Show toast" }));
    expect(screen.getByRole("status")).toHaveTextContent("Activity posted");
  });

  it("hides the message after about 2.5 seconds (US-04 AC4)", async () => {
    // shouldAdvanceTime: Testing Library's async helpers wait on a real-looking setTimeout, which
    // never fires under fully faked timers and hangs user-event.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <ToastProvider>
        <Probe />
      </ToastProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Show toast" }));
    expect(screen.getByRole("status")).toHaveTextContent("Activity posted");
    act(() => {
      vi.advanceTimersByTime(2600);
    });
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("throws a clear error when used outside the provider (US-04 AC4)", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow("useToast must be used inside <ToastProvider>.");
  });
});
