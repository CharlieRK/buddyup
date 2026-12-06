import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Client from "@/lib/requests/client";
import { JoinRequestButton } from "@/components/activities/JoinRequestButton";

const sendJoinRequest = vi.fn<typeof Client.sendJoinRequest>();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/requests/client", () => ({
  sendJoinRequest: (...args: Parameters<typeof Client.sendJoinRequest>) => sendJoinRequest(...args),
  withdrawJoinRequest: vi.fn(),
}));

beforeEach(() => sendJoinRequest.mockReset());

async function submitWith(code: string, status: number) {
  sendJoinRequest.mockResolvedValue({ ok: false, status, code });
  const user = userEvent.setup();
  render(<JoinRequestButton activityId="a" hostName="Hana" viewerState="can-request" onNotify={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: "Request to join" }));
  await user.click(screen.getByRole("button", { name: "Send request" }));
}

describe("JoinRequestButton limit messages (US-07, security)", () => {
  it("explains the pending cap and how to fix it", async () => {
    await submitWith("PENDING_LIMIT", 409);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You have 20 pending requests. Withdraw one before asking to join another.",
    );
  });

  it("tells the user to slow down when rate limited", async () => {
    await submitWith("RATE_LIMITED", 429);
    expect(await screen.findByRole("alert")).toHaveTextContent("You're sending requests too fast. Wait a moment and try again.");
  });

  it("asks to try again on a concurrent update", async () => {
    await submitWith("CONCURRENT_UPDATE", 409);
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many people are joining at once. Try again.");
  });
});
