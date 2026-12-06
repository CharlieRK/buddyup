import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Client from "@/lib/reports/client";
import { ReportButton } from "@/components/reports/ReportButton";

const sendReport = vi.fn<typeof Client.sendReport>();
vi.mock("@/lib/reports/client", () => ({
  sendReport: (...args: Parameters<typeof Client.sendReport>) => sendReport(...args),
}));

type Props = Parameters<typeof ReportButton>[0];

// jsdom has no showModal/close for <dialog>, so stub them with the open attribute.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

function setup(props: Partial<Props> = {}) {
  const onNotify = vi.fn();
  const view = render(<ReportButton targetType="ACTIVITY" targetId="act1" onNotify={onNotify} {...props} />);
  return { onNotify, user: userEvent.setup(), ...view };
}

async function openDialog(user: ReturnType<typeof userEvent.setup>, name = "Report this activity") {
  await user.click(screen.getByRole("button", { name }));
  return screen.getByRole("dialog", { name });
}

beforeEach(() => {
  sendReport.mockReset();
  sendReport.mockResolvedValue({ ok: true });
});

describe("ReportButton: trigger (US-12 AC1)", () => {
  it("shows Report this activity for an activity", () => {
    setup();
    expect(screen.getByRole("button", { name: "Report this activity" })).toBeEnabled();
  });

  it("shows Report this user for a user profile", () => {
    setup({ targetType: "USER", targetId: "u9" });
    expect(screen.getByRole("button", { name: "Report this user" })).toBeEnabled();
  });

  it("uses a custom label when given", () => {
    setup({ label: "Report" });
    expect(screen.getByRole("button", { name: "Report" })).toBeInTheDocument();
  });

  it("does not show the form until the button is clicked", () => {
    setup();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send report" })).not.toBeInTheDocument();
  });
});

describe("ReportButton: form (US-12 AC2)", () => {
  it("opens a dialog named after the target with four reason radios, details and buttons", async () => {
    const { user } = setup();
    const dialog = await openDialog(user);
    const group = within(dialog).getByRole("group", { name: "Reason" });
    const radios = within(group).getAllByRole("radio");
    expect(radios).toHaveLength(4);
    for (const name of ["Spam", "Harassment", "Unsafe", "Other"]) {
      expect(within(group).getByRole("radio", { name })).not.toBeChecked();
    }
    expect(within(dialog).getByLabelText("Details (optional)")).toHaveAttribute("maxlength", "500");
    expect(within(dialog).getByText("0/500")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Send report" })).toBeEnabled();
  });

  it("names the dialog Report this user for a user", async () => {
    const { user } = setup({ targetType: "USER", targetId: "u9" });
    await openDialog(user, "Report this user");
  });

  it("updates the character counter while typing", async () => {
    const { user } = setup();
    await openDialog(user);
    await user.type(screen.getByLabelText("Details (optional)"), "hello");
    expect(screen.getByText("5/500")).toBeInTheDocument();
  });

  it("stops typing at 500 characters", async () => {
    const { user } = setup();
    await openDialog(user);
    const textarea = screen.getByLabelText("Details (optional)");
    await user.click(textarea);
    await user.paste("a".repeat(600));
    expect(textarea).toHaveValue("a".repeat(500));
    expect(screen.getByText("500/500")).toBeInTheDocument();
  });

  it("asks for a reason and sends nothing when none is picked", async () => {
    const { user } = setup();
    await openDialog(user);
    await user.click(screen.getByRole("button", { name: "Send report" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Pick a reason.");
    expect(sendReport).not.toHaveBeenCalled();
  });

  it("sends the picked reason and trimmed details for an activity", async () => {
    const { user } = setup();
    await openDialog(user);
    await user.click(screen.getByRole("radio", { name: "Harassment" }));
    await user.type(screen.getByLabelText("Details (optional)"), "  rude host  ");
    await user.click(screen.getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(sendReport).toHaveBeenCalledWith("ACTIVITY", "act1", "HARASSMENT", "rude host"));
  });

  it("sends a user report with empty details as undefined", async () => {
    const { user } = setup({ targetType: "USER", targetId: "u9" });
    await openDialog(user, "Report this user");
    await user.click(screen.getByRole("radio", { name: "Spam" }));
    await user.type(screen.getByLabelText("Details (optional)"), "   ");
    await user.click(screen.getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(sendReport).toHaveBeenCalledWith("USER", "u9", "SPAM", undefined));
  });

  it("closes on Cancel without sending", async () => {
    const { user } = setup();
    const dialog = await openDialog(user);
    await user.click(screen.getByRole("radio", { name: "Unsafe" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(dialog).not.toHaveAttribute("open");
    expect(sendReport).not.toHaveBeenCalled();
  });

  it("closes on Escape without sending and returns focus to the trigger", async () => {
    const { user } = setup();
    const dialog = await openDialog(user);
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
    expect(sendReport).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", { name: "Report this activity" })).toHaveFocus());
  });

  it("disables Send report with aria-busy while in flight and sends only once", async () => {
    let finish: (value: Awaited<ReturnType<typeof Client.sendReport>>) => void = () => {};
    sendReport.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { user } = setup();
    await openDialog(user);
    await user.click(screen.getByRole("radio", { name: "Spam" }));
    await user.click(screen.getByRole("button", { name: "Send report" }));

    const button = screen.getByRole("button", { name: "Send report" });
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(sendReport).toHaveBeenCalledTimes(1);

    finish({ ok: true });
    expect(await screen.findByRole("status")).toHaveTextContent("Report sent");
  });
});

describe("ReportButton: confirmation (US-12 AC4)", () => {
  async function submit(user: ReturnType<typeof userEvent.setup>) {
    await openDialog(user);
    await user.click(screen.getByRole("radio", { name: "Spam" }));
    await user.click(screen.getByRole("button", { name: "Send report" }));
  }

  it("closes the dialog, says Report sent and notifies", async () => {
    const { user, onNotify } = setup();
    await submit(user);
    expect(await screen.findByRole("status")).toHaveTextContent("Report sent");
    expect(onNotify).toHaveBeenCalledWith("Report sent");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows Report sent in a status region when onNotify is not given", async () => {
    const { user } = setup({ onNotify: undefined });
    await submit(user);
    expect(await screen.findByRole("status")).toHaveTextContent("Report sent");
  });

  it("relabels the trigger Reported and disables it (US-12 AC3)", async () => {
    const { user } = setup();
    await submit(user);
    const trigger = await screen.findByRole("button", { name: "Reported" });
    expect(trigger).toBeDisabled();
  });
});

describe("ReportButton: errors", () => {
  async function submitWith(result: Awaited<ReturnType<typeof Client.sendReport>>) {
    sendReport.mockResolvedValue(result);
    const view = setup();
    await openDialog(view.user);
    await view.user.click(screen.getByRole("radio", { name: "Spam" }));
    await view.user.click(screen.getByRole("button", { name: "Send report" }));
    return view;
  }

  it("explains a duplicate report and marks the target Reported (US-12 AC3)", async () => {
    await submitWith({ ok: false, status: 409, code: "ALREADY_REPORTED" });
    expect(await screen.findByText("You already reported this.")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Reported" })).toBeDisabled();
  });

  it("explains rate limiting", async () => {
    await submitWith({ ok: false, status: 429, code: "RATE_LIMITED" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many reports. Try again later.");
  });

  it("asks a signed-out user to sign in", async () => {
    await submitWith({ ok: false, status: 401, code: "UNAUTHENTICATED" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign in to send a report.");
  });

  it.each([
    ["INTERNAL_ERROR", 500],
    ["NETWORK_ERROR", 0],
    ["UNKNOWN", 502],
  ])("shows a generic message for %s", async (code, status) => {
    await submitWith({ ok: false, status, code });
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
  });

  it("does not report success after an error", async () => {
    const { onNotify } = await submitWith({ ok: false, status: 500, code: "INTERNAL_ERROR" });
    await screen.findByRole("alert");
    expect(onNotify).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Reported" })).not.toBeInTheDocument();
  });
});
