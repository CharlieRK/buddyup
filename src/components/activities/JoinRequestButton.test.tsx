import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Client from "@/lib/requests/client";
import { JoinRequestButton } from "@/components/activities/JoinRequestButton";

const refresh = vi.fn();
const sendJoinRequest = vi.fn<typeof Client.sendJoinRequest>();
const withdrawJoinRequest = vi.fn<typeof Client.withdrawJoinRequest>();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/requests/client", () => ({
  sendJoinRequest: (...args: Parameters<typeof Client.sendJoinRequest>) => sendJoinRequest(...args),
  withdrawJoinRequest: (...args: Parameters<typeof Client.withdrawJoinRequest>) =>
    withdrawJoinRequest(...args),
}));

type Props = Parameters<typeof JoinRequestButton>[0];

function setup(props: Partial<Props> = {}) {
  const onNotify = vi.fn();
  const view = render(
    <JoinRequestButton
      activityId="act1"
      hostName="Hana"
      viewerState="can-request"
      onNotify={onNotify}
      {...props}
    />,
  );
  return { onNotify, user: userEvent.setup(), ...view };
}

const MESSAGE_LABEL = "Message to Hana (optional)";
const SENT = { ok: true, request: { id: "new1", status: "PENDING" } } as const;
const WITHDRAWN = { ok: true, request: { id: "r1", status: "WITHDRAWN" } } as const;

beforeEach(() => {
  refresh.mockReset();
  sendJoinRequest.mockReset();
  withdrawJoinRequest.mockReset();
  sendJoinRequest.mockResolvedValue(SENT);
  withdrawJoinRequest.mockResolvedValue(WITHDRAWN);
});

describe("JoinRequestButton: can-request", () => {
  it("shows a Request to join button and no form yet (US-07 AC1)", () => {
    setup();
    expect(screen.getByRole("button", { name: "Request to join" })).toBeEnabled();
    expect(screen.queryByLabelText(MESSAGE_LABEL)).not.toBeInTheDocument();
  });

  it("reveals an optional message field, Send request and Cancel when clicked (US-07 AC1)", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Request to join" }));
    const textarea = screen.getByLabelText(MESSAGE_LABEL);
    expect(textarea).toHaveAttribute("maxlength", "200");
    expect(screen.getByText("0/200")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send request" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("updates the character counter while typing (US-07 AC1)", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Request to join" }));
    await user.type(screen.getByLabelText(MESSAGE_LABEL), "hello");
    expect(screen.getByText("5/200")).toBeInTheDocument();
  });

  it("hides the form on Cancel without sending anything (US-07 AC1)", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Request to join" }));
    await user.type(screen.getByLabelText(MESSAGE_LABEL), "hello");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText(MESSAGE_LABEL)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Request to join" })).toBeInTheDocument();
    expect(sendJoinRequest).not.toHaveBeenCalled();
  });

  it("sends the trimmed message, switches to pending and notifies (US-07 AC1)", async () => {
    const { user, onNotify } = setup();
    await user.click(screen.getByRole("button", { name: "Request to join" }));
    await user.type(screen.getByLabelText(MESSAGE_LABEL), "  I bring a ball  ");
    await user.click(screen.getByRole("button", { name: "Send request" }));

    await waitFor(() => expect(sendJoinRequest).toHaveBeenCalledWith("act1", "I bring a ball"));
    expect(await screen.findByText("Waiting for Hana")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Withdraw request" })).toBeInTheDocument();
    expect(onNotify).toHaveBeenCalledWith("Request sent");
  });

  it("passes an empty message as undefined (US-07 AC1)", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Request to join" }));
    await user.type(screen.getByLabelText(MESSAGE_LABEL), "   ");
    await user.click(screen.getByRole("button", { name: "Send request" }));
    await waitFor(() => expect(sendJoinRequest).toHaveBeenCalledWith("act1", undefined));
  });

  it("shows Request sent in a status region when onNotify is not given (US-07 AC1)", async () => {
    const { user } = setup({ onNotify: undefined });
    await user.click(screen.getByRole("button", { name: "Request to join" }));
    await user.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Request sent");
  });

  it("can withdraw the request it just sent using the new request id (US-07 AC4)", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Request to join" }));
    await user.click(screen.getByRole("button", { name: "Send request" }));
    await user.click(await screen.findByRole("button", { name: "Withdraw request" }));
    await waitFor(() => expect(withdrawJoinRequest).toHaveBeenCalledWith("new1"));
  });

  it("disables Send request with aria-busy while in flight and ignores a second click (US-07 AC3)", async () => {
    let finish: (value: Awaited<ReturnType<typeof Client.sendJoinRequest>>) => void = () => {};
    sendJoinRequest.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Request to join" }));
    await user.click(screen.getByRole("button", { name: "Send request" }));

    const button = screen.getByRole("button", { name: "Send request" });
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(sendJoinRequest).toHaveBeenCalledTimes(1);

    finish(SENT);
    expect(await screen.findByText("Waiting for Hana")).toBeInTheDocument();
  });
});

describe("JoinRequestButton: send errors", () => {
  async function sendWithError(code: string, status = 409) {
    sendJoinRequest.mockResolvedValue({ ok: false, status, code });
    const view = setup();
    await view.user.click(screen.getByRole("button", { name: "Request to join" }));
    await view.user.click(screen.getByRole("button", { name: "Send request" }));
    return view;
  }

  it("explains a duplicate request and refreshes the page (US-07 AC3)", async () => {
    await sendWithError("DUPLICATE_REQUEST");
    expect(await screen.findByRole("alert")).toHaveTextContent("You already asked to join this activity.");
    expect(refresh).toHaveBeenCalled();
  });

  it("explains a full activity and switches to the full view (US-07 AC2)", async () => {
    await sendWithError("ACTIVITY_FULL");
    expect(await screen.findByRole("alert")).toHaveTextContent("This activity is full.");
    expect(await screen.findByRole("button", { name: "Full" })).toBeDisabled();
  });

  it("explains a closed activity and switches to the closed view (US-07 AC2)", async () => {
    await sendWithError("INVALID_STATE");
    expect(await screen.findByRole("alert")).toHaveTextContent("This activity is closed.");
    expect(await screen.findByRole("button", { name: "Closed" })).toBeDisabled();
  });

  it("explains that you cannot join your own activity (US-07 AC2)", async () => {
    await sendWithError("FORBIDDEN", 403);
    expect(await screen.findByRole("alert")).toHaveTextContent("You can't request to join your own activity.");
  });

  it("asks a signed-out user to log in (US-07 AC1)", async () => {
    await sendWithError("UNAUTHENTICATED", 401);
    expect(await screen.findByRole("alert")).toHaveTextContent("Log in to request to join.");
  });

  it.each([
    ["INTERNAL_ERROR", 500],
    ["NETWORK_ERROR", 0],
    ["UNKNOWN", 502],
  ])("shows a generic message for %s (US-07 AC1)", async (code, status) => {
    await sendWithError(code, status);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
  });

  it("does not report success after an error (US-07 AC1)", async () => {
    const { onNotify } = await sendWithError("INTERNAL_ERROR", 500);
    await screen.findByRole("alert");
    expect(onNotify).not.toHaveBeenCalled();
  });
});

describe("JoinRequestButton: other viewer states", () => {
  it("pending shows Waiting for the host and a Withdraw request button (US-07 AC4)", () => {
    setup({ viewerState: "pending", requestId: "r1" });
    expect(screen.getByText("Waiting for Hana")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Withdraw request" })).toBeEnabled();
  });

  it("withdraws the pending request, returns to Request to join and notifies (US-07 AC4)", async () => {
    const { user, onNotify } = setup({ viewerState: "pending", requestId: "r1" });
    await user.click(screen.getByRole("button", { name: "Withdraw request" }));
    await waitFor(() => expect(withdrawJoinRequest).toHaveBeenCalledWith("r1"));
    expect(await screen.findByRole("button", { name: "Request to join" })).toBeInTheDocument();
    expect(onNotify).toHaveBeenCalledWith("Request withdrawn");
  });

  it("shows Request withdrawn in a status region when onNotify is not given (US-07 AC4)", async () => {
    const { user } = setup({ viewerState: "pending", requestId: "r1", onNotify: undefined });
    await user.click(screen.getByRole("button", { name: "Withdraw request" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Request withdrawn");
  });

  it("disables Withdraw request with aria-busy while in flight and ignores a second click (US-07 AC4)", async () => {
    let finish: (value: Awaited<ReturnType<typeof Client.withdrawJoinRequest>>) => void = () => {};
    withdrawJoinRequest.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { user } = setup({ viewerState: "pending", requestId: "r1" });
    await user.click(screen.getByRole("button", { name: "Withdraw request" }));

    const button = screen.getByRole("button", { name: "Withdraw request" });
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(withdrawJoinRequest).toHaveBeenCalledTimes(1);

    finish(WITHDRAWN);
    expect(await screen.findByRole("button", { name: "Request to join" })).toBeInTheDocument();
  });

  it("tells the user a request can no longer be withdrawn and refreshes (US-07 AC4)", async () => {
    withdrawJoinRequest.mockResolvedValue({ ok: false, status: 409, code: "INVALID_STATE" });
    const { user } = setup({ viewerState: "pending", requestId: "r1" });
    await user.click(screen.getByRole("button", { name: "Withdraw request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This request can't be withdrawn anymore.");
    expect(refresh).toHaveBeenCalled();
  });

  it("shows a generic message for other withdraw errors (US-07 AC4)", async () => {
    withdrawJoinRequest.mockResolvedValue({ ok: false, status: 0, code: "NETWORK_ERROR" });
    const { user, onNotify } = setup({ viewerState: "pending", requestId: "r1" });
    await user.click(screen.getByRole("button", { name: "Withdraw request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(onNotify).not.toHaveBeenCalled();
  });

  it("approved shows You're in and no action buttons (US-07 AC5)", () => {
    setup({ viewerState: "approved", requestId: "r1" });
    expect(screen.getByText("You're in")).toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("declined shows a disabled Request declined button (US-07 AC3)", () => {
    setup({ viewerState: "declined", requestId: "r1" });
    expect(screen.getByRole("button", { name: "Request declined" })).toBeDisabled();
  });

  it("full shows a disabled Full button (US-07 AC2)", () => {
    setup({ viewerState: "full" });
    expect(screen.getByRole("button", { name: "Full" })).toBeDisabled();
  });

  it("closed shows a disabled Closed button (US-07 AC2)", () => {
    setup({ viewerState: "closed" });
    expect(screen.getByRole("button", { name: "Closed" })).toBeDisabled();
  });
});
