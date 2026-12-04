import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Client from "@/lib/profile/client";
import { ProfileEditor } from "@/components/profile/ProfileEditor";

const saveProfile = vi.fn<typeof Client.saveProfile>();
vi.mock("@/lib/profile/client", () => ({
  saveProfile: (...args: Parameters<typeof Client.saveProfile>) => saveProfile(...args),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

const PROFILE = {
  id: "u1",
  name: "Ada Lovelace",
  email: "ada@northeastern.edu",
  major: "Mathematics",
  gradYear: 2027,
  interests: ["Chess"],
};

function setup() {
  render(<ProfileEditor initialProfile={PROFILE} />);
  return userEvent.setup();
}

async function openForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Edit profile" }));
}

beforeEach(() => {
  saveProfile.mockReset();
  saveProfile.mockImplementation(async (input) => ({ ok: true, profile: { ...PROFILE, ...input } }));
});

describe("ProfileEditor", () => {
  it("shows the profile card and an Edit profile button, with no form yet (US-03 AC2)", () => {
    setup();
    expect(screen.getByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit profile" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Display name")).not.toBeInTheDocument();
  });

  it("opens a form with display name, major, graduation year, interests, Save profile and Cancel (US-03 AC1, AC2)", async () => {
    const user = setup();
    await openForm(user);
    expect(screen.getByLabelText("Display name")).toHaveValue("Ada Lovelace");
    expect(screen.getByLabelText("Major")).toHaveValue("Mathematics");
    expect(screen.getByLabelText("Graduation year")).toBeInTheDocument();
    expect(screen.getByLabelText("Interests")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Chess" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save profile" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("shows Add your name. under the field and does not save an empty name (US-03 AC1)", async () => {
    const user = setup();
    await openForm(user);
    const name = screen.getByLabelText("Display name");
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByText("Add your name.")).toBeInTheDocument();
    expect(name).toHaveAccessibleDescription(expect.stringContaining("Add your name."));
    expect(saveProfile).not.toHaveBeenCalled();
  });

  it("saves the edited profile, closes the form, updates the card and says Profile saved (US-03 AC2)", async () => {
    const user = setup();
    await openForm(user);
    const name = screen.getByLabelText("Display name");
    await user.clear(name);
    await user.type(name, "Ada King");
    await user.clear(screen.getByLabelText("Major"));
    await user.type(screen.getByLabelText("Interests"), "Hiking{Enter}");
    await user.click(screen.getByRole("button", { name: "Save profile" }));

    await waitFor(() =>
      // gradYear was not touched, so it is not sent (PATCH semantics, #41 review item 2).
      expect(saveProfile).toHaveBeenCalledWith({
        name: "Ada King",
        major: null,
        interests: ["Chess", "Hiking"],
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Profile saved");
    expect(screen.getByRole("heading", { name: "Ada King" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Display name")).not.toBeInTheDocument();
  });

  it("shows a server field error under the field and keeps the form open (US-03 AC1)", async () => {
    saveProfile.mockResolvedValue({
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      fields: { name: ["Use 60 characters or fewer."] },
    });
    const user = setup();
    await openForm(user);
    // An unchanged form no longer sends a request, so change a field to reach the server.
    await user.type(screen.getByLabelText("Display name"), " L");
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByText("Use 60 characters or fewer.")).toBeInTheDocument();
    expect(screen.getByLabelText("Display name")).toBeInTheDocument();
    expect(screen.queryByText("Profile saved")).not.toBeInTheDocument();
  });

  it("shows an alert and keeps the form open when saving fails without field errors (US-03 AC2)", async () => {
    saveProfile.mockResolvedValue({ ok: false, status: 0, code: "NETWORK_ERROR" });
    const user = setup();
    await openForm(user);
    // An unchanged form no longer sends a request, so change a field to reach the server.
    await user.type(screen.getByLabelText("Major"), " and Physics");
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save your profile. Try again.");
    expect(screen.getByRole("button", { name: "Save profile" })).toBeInTheDocument();
  });

  it("closes on Cancel without saving and keeps the old values (US-03 AC2)", async () => {
    const user = setup();
    await openForm(user);
    await user.type(screen.getByLabelText("Display name"), " Changed");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(saveProfile).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Display name")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument();
  });
});

// #41 review item 2: the editor used to send every field, so a saved graduation year that had left
// the [current year, +6] window blocked saving any other field after New Year.
describe("ProfileEditor: sends only the fields that changed (US-03 AC2, #41 review)", () => {
  afterEach(() => vi.useRealTimers());

  it("sends only { major } when only the major changed", async () => {
    const user = setup();
    await openForm(user);
    const major = screen.getByLabelText("Major");
    await user.clear(major);
    await user.type(major, "Physics");
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(saveProfile).toHaveBeenCalledTimes(1));
    expect(saveProfile.mock.calls[0]?.[0]).toEqual({ major: "Physics" });
  });

  it("saves a major change on Jan 1 2027 when the saved year 2026 has left the window (year rollover)", async () => {
    // Only Date is faked, so user-event's own timers keep running.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-01T00:00:00.000Z"));
    render(<ProfileEditor initialProfile={{ ...PROFILE, gradYear: 2026 }} />);
    const user = userEvent.setup();
    await openForm(user);
    const major = screen.getByLabelText("Major");
    await user.clear(major);
    await user.type(major, "Physics");
    await user.click(screen.getByRole("button", { name: "Save profile" }));

    await waitFor(() => expect(saveProfile).toHaveBeenCalledTimes(1));
    expect(saveProfile.mock.calls[0]?.[0]).toEqual({ major: "Physics" });
    expect(await screen.findByRole("status")).toHaveTextContent("Profile saved");
    expect(screen.queryByText(/Pick a year between/)).not.toBeInTheDocument();
  });

  it("sends only { interests } when only the interests changed", async () => {
    const user = setup();
    await openForm(user);
    await user.type(screen.getByLabelText("Interests"), "Hiking{Enter}");
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(saveProfile).toHaveBeenCalledTimes(1));
    expect(saveProfile.mock.calls[0]?.[0]).toEqual({ interests: ["Chess", "Hiking"] });
  });

  it("still sends an explicit clear: { major: null, gradYear: null } when both are cleared", async () => {
    const user = setup();
    await openForm(user);
    await user.clear(screen.getByLabelText("Major"));
    await user.selectOptions(screen.getByLabelText("Graduation year"), "Not set");
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(saveProfile).toHaveBeenCalledTimes(1));
    expect(saveProfile.mock.calls[0]?.[0]).toEqual({ major: null, gradYear: null });
  });

  it("still sends { interests: [] } when every interest is removed", async () => {
    const user = setup();
    await openForm(user);
    await user.click(screen.getByRole("button", { name: "Remove Chess" }));
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(saveProfile).toHaveBeenCalledTimes(1));
    expect(saveProfile.mock.calls[0]?.[0]).toEqual({ interests: [] });
  });

  it("does not send a request and closes the form when nothing changed", async () => {
    const user = setup();
    await openForm(user);
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(screen.queryByLabelText("Display name")).not.toBeInTheDocument());
    expect(saveProfile).not.toHaveBeenCalled();
    expect(screen.queryByText("Profile saved")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument();
  });

  it("treats a major typed and erased again as unchanged when none was saved", async () => {
    render(<ProfileEditor initialProfile={{ ...PROFILE, major: null }} />);
    const user = userEvent.setup();
    await openForm(user);
    const major = screen.getByLabelText("Major");
    await user.type(major, "X");
    await user.clear(major);
    await user.type(screen.getByLabelText("Display name"), " K");
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(saveProfile).toHaveBeenCalledTimes(1));
    expect(saveProfile.mock.calls[0]?.[0]).toEqual({ name: "Ada Lovelace K" });
  });
});
