import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Client from "@/lib/requests/client";
import { WithdrawRequestButton } from "@/components/requests/WithdrawRequestButton";

const refresh = vi.fn();
const withdrawJoinRequest = vi.fn<typeof Client.withdrawJoinRequest>();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/requests/client", () => ({
  withdrawJoinRequest: (...args: Parameters<typeof Client.withdrawJoinRequest>) =>
    withdrawJoinRequest(...args),
}));

const NAME = "Withdraw request for Pickup soccer";

function setup(withNotify = true) {
  const onNotify = vi.fn();
  render(
    <WithdrawRequestButton
      requestId="r1"
      activityTitle="Pickup soccer"
      onNotify={withNotify ? onNotify : undefined}
    />,
  );
  return { onNotify, user: userEvent.setup() };
}

beforeEach(() => {
  refresh.mockReset();
  withdrawJoinRequest.mockReset();
  withdrawJoinRequest.mockResolvedValue({ ok: true, request: { id: "r1", status: "WITHDRAWN" } });
});

describe("WithdrawRequestButton", () => {
  it("has an accessible name that includes the activity title (US-07 AC4)", () => {
    setup();
    expect(screen.getByRole("button", { name: NAME })).toBeEnabled();
  });

  it("withdraws the request, notifies and refreshes the list (US-07 AC4)", async () => {
    const { user, onNotify } = setup();
    await user.click(screen.getByRole("button", { name: NAME }));
    await waitFor(() => expect(withdrawJoinRequest).toHaveBeenCalledWith("r1"));
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith("Request withdrawn"));
    expect(refresh).toHaveBeenCalled();
  });

  it("shows Request withdrawn in a status region when onNotify is not given (US-07 AC4)", async () => {
    const { user } = setup(false);
    await user.click(screen.getByRole("button", { name: NAME }));
    expect(await screen.findByRole("status")).toHaveTextContent("Request withdrawn");
    expect(refresh).toHaveBeenCalled();
  });

  it("tells the user a request can no longer be withdrawn and refreshes (US-07 AC4)", async () => {
    withdrawJoinRequest.mockResolvedValue({ ok: false, status: 409, code: "INVALID_STATE" });
    const { user, onNotify } = setup();
    await user.click(screen.getByRole("button", { name: NAME }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This request can't be withdrawn anymore.");
    expect(refresh).toHaveBeenCalled();
    expect(onNotify).not.toHaveBeenCalled();
  });

  it.each([
    ["FORBIDDEN", 403],
    ["NETWORK_ERROR", 0],
    ["INTERNAL_ERROR", 500],
  ])("shows a generic message for %s and does not refresh (US-07 AC4)", async (code, status) => {
    withdrawJoinRequest.mockResolvedValue({ ok: false, status, code });
    const { user, onNotify } = setup();
    await user.click(screen.getByRole("button", { name: NAME }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(onNotify).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("disables the button with aria-busy while pending and ignores a second click (US-07 AC4)", async () => {
    let finish: (value: Awaited<ReturnType<typeof Client.withdrawJoinRequest>>) => void = () => {};
    withdrawJoinRequest.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { user, onNotify } = setup();
    await user.click(screen.getByRole("button", { name: NAME }));

    const button = screen.getByRole("button", { name: NAME });
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(withdrawJoinRequest).toHaveBeenCalledTimes(1);

    finish({ ok: true, request: { id: "r1", status: "WITHDRAWN" } });
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith("Request withdrawn"));
  });
});
