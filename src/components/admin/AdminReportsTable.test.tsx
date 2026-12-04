import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Client from "@/lib/admin/client";
import type { AdminReportDto } from "@/lib/services/admin";
import { AdminReportsTable } from "@/components/admin/AdminReportsTable";

const resolveReportRequest = vi.fn<typeof Client.resolveReportRequest>();
vi.mock("@/lib/admin/client", () => ({
  resolveReportRequest: (...args: Parameters<typeof Client.resolveReportRequest>) => resolveReportRequest(...args),
}));
// In case the table refreshes server data after an action.
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

const ACTIVITY_REPORT: AdminReportDto = {
  id: "rep1",
  targetType: "ACTIVITY",
  targetId: "act1",
  target: { label: "Pickup soccer", removed: false },
  reason: "SPAM",
  details: "Posts ads every day",
  reporter: { id: "u2", name: "Ada Lovelace" },
  createdAt: "2026-11-30T12:00:00.000Z",
};

const USER_REPORT: AdminReportDto = {
  id: "rep2",
  targetType: "USER",
  targetId: "u9",
  target: { label: "Sam Lee", removed: false },
  reason: "HARASSMENT",
  details: null,
  reporter: { id: "u3", name: "Grace Hopper" },
  createdAt: "2026-11-29T12:00:00.000Z",
};

function setup(reports: AdminReportDto[] = [ACTIVITY_REPORT, USER_REPORT]) {
  render(<AdminReportsTable reports={reports} />);
  return userEvent.setup();
}

const activityRow = () => screen.getByRole("row", { name: /Pickup soccer/ });
const userRow = () => screen.getByRole("row", { name: /Sam Lee/ });

beforeEach(() => {
  resolveReportRequest.mockReset();
  resolveReportRequest.mockImplementation(async (_id, action) => ({
    ok: true,
    status: action === "DISMISS" ? "DISMISSED" : "ACTIONED",
  }));
});

describe("AdminReportsTable: listing (US-13 AC2)", () => {
  it("shows a table with Reason, Reported, Reported by, Date and Actions columns (US-13 AC2)", () => {
    setup();
    for (const name of ["Reason", "Reported", "Reported by", "Date", "Actions"]) {
      expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
    }
  });

  it("shows the target, reason label, reporter and date of an activity report (US-13 AC2)", () => {
    setup();
    const row = activityRow();
    expect(within(row).getByText("Activity: “Pickup soccer”")).toBeInTheDocument();
    expect(within(row).getByText("Spam")).toBeInTheDocument();
    expect(within(row).getByText("Ada Lovelace")).toBeInTheDocument();
    expect(row).toHaveTextContent(/2026|Nov|11\/30/);
  });

  it("shows the target, reason label and reporter of a user report (US-13 AC2)", () => {
    setup();
    const row = userRow();
    expect(within(row).getByText("User: Sam Lee")).toBeInTheDocument();
    expect(within(row).getByText("Harassment")).toBeInTheDocument();
    expect(within(row).getByText("Grace Hopper")).toBeInTheDocument();
  });

  it.each([
    ["UNSAFE", "Unsafe"],
    ["OTHER", "Other"],
  ] as const)("labels reason %s as %s (US-13 AC2)", (reason, label) => {
    setup([{ ...ACTIVITY_REPORT, reason }]);
    expect(within(activityRow()).getByText(label)).toBeInTheDocument();
  });

  it("shows the reporter's details as plain text (US-13 AC2, security)", () => {
    const details = "<img src=x onerror=alert(1)> <b>bold</b>";
    setup([{ ...ACTIVITY_REPORT, details }]);
    expect(within(activityRow()).getByText(details)).toBeInTheDocument();
    expect(activityRow().querySelector("img, b")).toBeNull();
  });

  it("says Activity (removed) or User (removed) when the target was deleted (US-13 AC2)", () => {
    setup([
      { ...ACTIVITY_REPORT, target: { label: null, removed: true } },
      { ...USER_REPORT, target: { label: null, removed: true } },
    ]);
    expect(screen.getByText("Activity (removed)")).toBeInTheDocument();
    expect(screen.getByText("User (removed)")).toBeInTheDocument();
  });

  it("invites calm when there are no open reports (US-13 AC2)", () => {
    setup([]);
    expect(screen.getByText("No open reports. Nice and quiet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();
  });
});

describe("AdminReportsTable: actions per row (US-13 AC3)", () => {
  it("offers Dismiss and Remove activity on an activity report, not Suspend user (US-13 AC3)", () => {
    setup();
    const row = activityRow();
    expect(within(row).getByRole("button", { name: "Dismiss" })).toBeEnabled();
    expect(within(row).getByRole("button", { name: "Remove activity" })).toBeEnabled();
    expect(within(row).queryByRole("button", { name: "Suspend user" })).not.toBeInTheDocument();
  });

  it("offers Dismiss and Suspend user on a user report, not Remove activity (US-13 AC3)", () => {
    setup();
    const row = userRow();
    expect(within(row).getByRole("button", { name: "Dismiss" })).toBeEnabled();
    expect(within(row).getByRole("button", { name: "Suspend user" })).toBeEnabled();
    expect(within(row).queryByRole("button", { name: "Remove activity" })).not.toBeInTheDocument();
  });

  it("dismisses right away, removes the row and says Report dismissed (US-13 AC3)", async () => {
    const user = setup();
    await user.click(within(activityRow()).getByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(resolveReportRequest).toHaveBeenCalledWith("rep1", "DISMISS"));
    expect(await screen.findByRole("status")).toHaveTextContent("Report dismissed");
    expect(screen.queryByRole("row", { name: /Pickup soccer/ })).not.toBeInTheDocument();
    expect(userRow()).toBeInTheDocument();
  });

  it("asks to confirm before removing an activity and sends nothing yet (US-13 AC3)", async () => {
    const user = setup();
    await user.click(within(activityRow()).getByRole("button", { name: "Remove activity" }));
    expect(screen.getByRole("button", { name: "Confirm remove" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(resolveReportRequest).not.toHaveBeenCalled();
  });

  it("goes back without sending when Cancel is clicked (US-13 AC3)", async () => {
    const user = setup();
    await user.click(within(activityRow()).getByRole("button", { name: "Remove activity" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Confirm remove" })).not.toBeInTheDocument();
    expect(within(activityRow()).getByRole("button", { name: "Remove activity" })).toBeInTheDocument();
    expect(resolveReportRequest).not.toHaveBeenCalled();
  });

  it("removes the activity on Confirm remove, drops the row and says Activity removed (US-13 AC3)", async () => {
    const user = setup();
    await user.click(within(activityRow()).getByRole("button", { name: "Remove activity" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove" }));
    await waitFor(() => expect(resolveReportRequest).toHaveBeenCalledWith("rep1", "REMOVE_ACTIVITY"));
    expect(resolveReportRequest).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("status")).toHaveTextContent("Activity removed");
    expect(screen.queryByRole("row", { name: /Pickup soccer/ })).not.toBeInTheDocument();
  });

  it("asks to confirm before suspending and suspends on Confirm suspend (US-13 AC3)", async () => {
    const user = setup();
    await user.click(within(userRow()).getByRole("button", { name: "Suspend user" }));
    expect(resolveReportRequest).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm suspend" }));
    await waitFor(() => expect(resolveReportRequest).toHaveBeenCalledWith("rep2", "SUSPEND_USER"));
    expect(await screen.findByRole("status")).toHaveTextContent("User suspended");
    expect(screen.queryByRole("row", { name: /Sam Lee/ })).not.toBeInTheDocument();
  });

  it("disables the row's buttons while sending and ignores a second click (US-13 AC3)", async () => {
    let finish: (value: Awaited<ReturnType<typeof Client.resolveReportRequest>>) => void = () => {};
    resolveReportRequest.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = setup();
    const row = activityRow();
    await user.click(within(row).getByRole("button", { name: "Dismiss" }));

    await waitFor(() => expect(within(row).getByRole("button", { name: "Dismiss" })).toBeDisabled());
    expect(within(row).getByRole("button", { name: "Remove activity" })).toBeDisabled();
    await user.click(within(row).getByRole("button", { name: "Dismiss" }));
    expect(resolveReportRequest).toHaveBeenCalledTimes(1);

    finish({ ok: true, status: "DISMISSED" });
    expect(await screen.findByRole("status")).toHaveTextContent("Report dismissed");
  });
});

describe("AdminReportsTable: failures (US-13 AC3)", () => {
  it("says another admin already resolved it and drops the row on 409 INVALID_STATE (US-13 AC3, concurrency)", async () => {
    resolveReportRequest.mockResolvedValue({ ok: false, status: 409, code: "INVALID_STATE" });
    const user = setup();
    await user.click(within(activityRow()).getByRole("button", { name: "Dismiss" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Another admin already resolved this report.");
    expect(screen.queryByRole("row", { name: /Pickup soccer/ })).not.toBeInTheDocument();
  });

  it.each([
    [500, "INTERNAL_ERROR"],
    [0, "NETWORK_ERROR"],
    [409, "TARGET_REMOVED"],
    [429, "RATE_LIMITED"],
  ])("shows That didn't work. Try again. for %s %s and keeps the row (US-13 AC3)", async (status, code) => {
    resolveReportRequest.mockResolvedValue({ ok: false, status, code });
    const user = setup();
    await user.click(within(userRow()).getByRole("button", { name: "Dismiss" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work. Try again.");
    expect(userRow()).toBeInTheDocument();
    expect(screen.queryByText("Report dismissed")).not.toBeInTheDocument();
  });

  it("lets the admin try again after a failure (US-13 AC3)", async () => {
    resolveReportRequest.mockResolvedValueOnce({ ok: false, status: 500, code: "INTERNAL_ERROR" });
    const user = setup();
    await user.click(within(activityRow()).getByRole("button", { name: "Dismiss" }));
    await screen.findByRole("alert");
    const retry = within(activityRow()).getByRole("button", { name: "Dismiss" });
    expect(retry).toBeEnabled();
    await user.click(retry);
    await waitFor(() => expect(resolveReportRequest).toHaveBeenCalledTimes(2));
  });
});
