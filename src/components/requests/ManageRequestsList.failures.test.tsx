import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Client from "@/lib/requests/client";
import { ManageRequestsList } from "@/components/requests/ManageRequestsList";

const refresh = vi.fn();
const decideJoinRequest = vi.fn<typeof Client.decideJoinRequest>();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/requests/client", () => ({
  decideJoinRequest: (...args: Parameters<typeof Client.decideJoinRequest>) => decideJoinRequest(...args),
}));

const REQUESTS = [
  {
    id: "r1",
    message: null,
    createdAt: "2026-12-01T14:00:00.000Z",
    requester: { id: "u1", name: "Ada Lovelace", major: null, gradYear: null, interests: [] },
  },
];

beforeEach(() => {
  refresh.mockReset();
  decideJoinRequest.mockReset();
});

describe("ManageRequestsList: lost or throttled answers (US-08 security)", () => {
  it.each([
    ["NETWORK_ERROR", 0],
    ["UNKNOWN", 200],
    ["INTERNAL_ERROR", 500],
  ])("refreshes the list after %s, because the server may have committed (US-08 security)", async (code, status) => {
    decideJoinRequest.mockResolvedValue({ ok: false, status, code });
    render(<ManageRequestsList activityId="act1" capacity={6} spotsTaken={3} status="OPEN" requests={REQUESTS} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Approve Ada Lovelace" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(refresh).toHaveBeenCalled();
  });

  it("tells the host to wait after 429 RATE_LIMITED instead of inviting a retry (US-08 security)", async () => {
    decideJoinRequest.mockResolvedValue({ ok: false, status: 429, code: "RATE_LIMITED" });
    render(<ManageRequestsList activityId="act1" capacity={6} spotsTaken={3} status="OPEN" requests={REQUESTS} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Approve Ada Lovelace" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests. Wait a moment and try again.");
    expect(screen.queryByText("Something went wrong. Try again.")).not.toBeInTheDocument();
  });
});
