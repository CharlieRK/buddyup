import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Client from "@/lib/requests/client";
import { ManageRequestsList } from "@/components/requests/ManageRequestsList";

const refresh = vi.fn();
const decideJoinRequest = vi.fn<typeof Client.decideJoinRequest>();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/requests/client", () => ({
  decideJoinRequest: (...args: Parameters<typeof Client.decideJoinRequest>) => decideJoinRequest(...args),
}));

type Props = Parameters<typeof ManageRequestsList>[0];

const REQUESTS: Props["requests"] = [
  {
    id: "r1",
    message: "Can I join? I bring a ball.",
    createdAt: "2026-12-01T14:00:00.000Z",
    requester: { id: "u1", name: "Ada Lovelace", major: "Mathematics", gradYear: 2027, interests: ["Chess", "Hiking"] },
  },
  {
    id: "r2",
    message: "Count me in",
    createdAt: "2026-12-01T15:00:00.000Z",
    requester: { id: "u2", name: "Grace Hopper", major: "Computer Science", gradYear: 2028, interests: ["Sailing"] },
  },
];

const BASE: Props = { activityId: "act1", capacity: 6, spotsTaken: 3, status: "OPEN", requests: REQUESTS };

function ok(spotsTaken: number, status = "OPEN", requestStatus = "APPROVED") {
  return {
    ok: true as const,
    request: { id: "r1", status: requestStatus },
    activity: { id: "act1", capacity: 6, spotsTaken, status },
  };
}

function setup(overrides: Partial<Props> = {}) {
  const props = { ...BASE, ...overrides };
  const view = render(<ManageRequestsList {...props} />);
  return { user: userEvent.setup(), rerender: (next: Partial<Props>) => view.rerender(<ManageRequestsList {...props} {...next} />) };
}

const approve = (name: string) => screen.getByRole("button", { name: `Approve ${name}` });
const decline = (name: string) => screen.getByRole("button", { name: `Decline ${name}` });
const counter = (text: string) => screen.getByRole("img", { name: text });

beforeEach(() => {
  refresh.mockReset();
  decideJoinRequest.mockReset();
  decideJoinRequest.mockResolvedValue(ok(4));
});

describe("ManageRequestsList: showing requests", () => {
  it("shows each requester's name, major, graduation year, interests and message (US-08 AC1)", () => {
    setup();
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText(/Mathematics/)).toBeInTheDocument();
    expect(screen.getByText(/2027/)).toBeInTheDocument();
    expect(screen.getByText(/Chess/)).toBeInTheDocument();
    expect(screen.getByText(/Hiking/)).toBeInTheDocument();
    expect(screen.getByText("Can I join? I bring a ball.")).toBeInTheDocument();

    expect(screen.getByText("Grace Hopper")).toBeInTheDocument();
    expect(screen.getByText(/Computer Science/)).toBeInTheDocument();
    expect(screen.getByText(/Sailing/)).toBeInTheDocument();
    expect(screen.getByText("Count me in")).toBeInTheDocument();
  });

  it("copes with a requester who has no major, year, interests or message (US-08 AC1)", () => {
    setup({
      requests: [
        { id: "r9", message: null, createdAt: "2026-12-01T14:00:00.000Z", requester: { id: "u9", name: "Sam Lee", major: null, gradYear: null, interests: [] } },
      ],
    });
    expect(screen.getByText("Sam Lee")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/null|undefined/);
  });

  it("gives every request an Approve and a Decline button named after the requester (US-08 AC2)", () => {
    setup();
    for (const name of ["Ada Lovelace", "Grace Hopper"]) {
      expect(approve(name)).toBeEnabled();
      expect(decline(name)).toBeEnabled();
    }
  });

  it("shows the seat counter from the props (US-08 AC4)", () => {
    setup();
    expect(counter("3 of 6 spots taken")).toBeInTheDocument();
  });

  it("shows No pending requests. and no buttons for an empty list (US-08 AC1)", () => {
    setup({ requests: [] });
    expect(screen.getByText("No pending requests.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approve|Decline/ })).not.toBeInTheDocument();
  });
});

describe("ManageRequestsList: approving and declining", () => {
  it("approves, announces Request approved and refreshes the page data (US-08 AC2)", async () => {
    const { user } = setup();
    await user.click(approve("Ada Lovelace"));
    await waitFor(() => expect(decideJoinRequest).toHaveBeenCalledWith("r1", "APPROVED"));
    expect(await screen.findByRole("status")).toHaveTextContent("Request approved");
    expect(refresh).toHaveBeenCalled();
  });

  it("declines, announces Request declined and refreshes the page data (US-08 AC2)", async () => {
    decideJoinRequest.mockResolvedValue(ok(3, "OPEN", "DECLINED"));
    const { user } = setup();
    await user.click(decline("Grace Hopper"));
    await waitFor(() => expect(decideJoinRequest).toHaveBeenCalledWith("r2", "DECLINED"));
    expect(await screen.findByRole("status")).toHaveTextContent("Request declined");
    expect(refresh).toHaveBeenCalled();
    expect(counter("3 of 6 spots taken")).toBeInTheDocument();
  });

  it("takes the new seat count from the server answer, not from local arithmetic (US-08 AC4)", async () => {
    // Props say 3 taken; the server says 4 (someone else was approved meanwhile).
    decideJoinRequest.mockResolvedValue(ok(4));
    const { user } = setup();
    await user.click(approve("Ada Lovelace"));
    expect(await screen.findByRole("img", { name: "4 of 6 spots taken" })).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "3 of 6 spots taken" })).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "5 of 6 spots taken" })).not.toBeInTheDocument();
  });

  it("shows Full and disables the other Approve buttons when the server says the last spot is taken (US-08 AC4)", async () => {
    decideJoinRequest.mockResolvedValue(ok(6, "FULL"));
    const { user } = setup({ spotsTaken: 5 });
    await user.click(approve("Ada Lovelace"));
    expect(await screen.findByRole("img", { name: "6 of 6 spots taken" })).toBeInTheDocument();
    expect(screen.getAllByText("Full").length).toBeGreaterThan(0);
    expect(approve("Grace Hopper")).toBeDisabled();
    expect(decline("Grace Hopper")).toBeEnabled();
  });

  it("lets props win again when they change after a server answer (US-08 AC4)", async () => {
    decideJoinRequest.mockResolvedValue(ok(4));
    const { user, rerender } = setup();
    await user.click(approve("Ada Lovelace"));
    expect(await screen.findByRole("img", { name: "4 of 6 spots taken" })).toBeInTheDocument();

    rerender({ spotsTaken: 5 });
    expect(counter("5 of 6 spots taken")).toBeInTheDocument();
    rerender({ spotsTaken: 3 });
    expect(counter("3 of 6 spots taken")).toBeInTheDocument();
  });

  it("disables the buttons while a decision is being sent and ignores a second click (US-08 AC2)", async () => {
    let finish: (value: Awaited<ReturnType<typeof Client.decideJoinRequest>>) => void = () => {};
    decideJoinRequest.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { user } = setup();
    await user.click(approve("Ada Lovelace"));

    await waitFor(() => expect(approve("Ada Lovelace")).toBeDisabled());
    expect(decline("Ada Lovelace")).toBeDisabled();
    await user.click(approve("Ada Lovelace"));
    expect(decideJoinRequest).toHaveBeenCalledTimes(1);

    finish(ok(4));
    expect(await screen.findByRole("status")).toHaveTextContent("Request approved");
  });
});

describe("ManageRequestsList: a full activity", () => {
  it("disables Approve and shows Full when spotsTaken has reached capacity, but keeps Decline (US-08 AC3)", async () => {
    decideJoinRequest.mockResolvedValue(ok(6, "FULL", "DECLINED"));
    const { user } = setup({ spotsTaken: 6, status: "FULL" });
    expect(screen.getAllByText("Full").length).toBeGreaterThan(0);
    for (const name of ["Ada Lovelace", "Grace Hopper"]) {
      expect(approve(name)).toBeDisabled();
      expect(decline(name)).toBeEnabled();
    }
    await user.click(decline("Ada Lovelace"));
    await waitFor(() => expect(decideJoinRequest).toHaveBeenCalledWith("r1", "DECLINED"));
    expect(decideJoinRequest).not.toHaveBeenCalledWith(expect.anything(), "APPROVED");
  });

  it("treats status FULL as full even if the count looks free (US-08 AC3)", () => {
    setup({ spotsTaken: 3, status: "FULL" });
    expect(approve("Ada Lovelace")).toBeDisabled();
    expect(decline("Ada Lovelace")).toBeEnabled();
  });

  it("does not call the server when a disabled Approve button is clicked (US-08 AC3)", async () => {
    const { user } = setup({ spotsTaken: 6, status: "FULL" });
    await user.click(approve("Ada Lovelace"));
    expect(decideJoinRequest).not.toHaveBeenCalled();
  });

  it("shows This activity is full., refreshes and disables every Approve button on 409 ACTIVITY_FULL (US-08 AC3)", async () => {
    decideJoinRequest.mockResolvedValue({ ok: false, status: 409, code: "ACTIVITY_FULL" });
    const { user, rerender } = setup();
    await user.click(approve("Ada Lovelace"));
    expect(await screen.findByRole("alert")).toHaveTextContent("This activity is full.");
    expect(refresh).toHaveBeenCalled();
    expect(approve("Ada Lovelace")).toBeDisabled();
    expect(approve("Grace Hopper")).toBeDisabled();
    expect(decline("Grace Hopper")).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    // router.refresh() delivers the corrected numbers as new props.
    rerender({ spotsTaken: 6, status: "FULL" });
    expect(counter("6 of 6 spots taken")).toBeInTheDocument();
  });

  it("says This request was already handled. and refreshes on 409 INVALID_STATE (US-08 AC2)", async () => {
    decideJoinRequest.mockResolvedValue({ ok: false, status: 409, code: "INVALID_STATE" });
    const { user } = setup();
    await user.click(decline("Grace Hopper"));
    expect(await screen.findByRole("alert")).toHaveTextContent("This request was already handled.");
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it.each([
    ["FORBIDDEN", 403],
    ["NETWORK_ERROR", 0],
    ["INTERNAL_ERROR", 500],
    ["RATE_LIMITED", 429],
  ])("shows a generic message for %s and no success toast (US-08 AC2)", async (code, status) => {
    decideJoinRequest.mockResolvedValue({ ok: false, status, code });
    const { user } = setup();
    await user.click(approve("Ada Lovelace"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("lets the host try again after a generic error (US-08 AC2)", async () => {
    decideJoinRequest.mockResolvedValueOnce({ ok: false, status: 500, code: "INTERNAL_ERROR" });
    const { user } = setup();
    await user.click(approve("Ada Lovelace"));
    await screen.findByRole("alert");
    expect(approve("Ada Lovelace")).toBeEnabled();
    await user.click(approve("Ada Lovelace"));
    await waitFor(() => expect(decideJoinRequest).toHaveBeenCalledTimes(2));
  });
});
