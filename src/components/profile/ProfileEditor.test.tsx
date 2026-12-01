import { beforeEach, describe, expect, it, vi } from "vitest";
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
      expect(saveProfile).toHaveBeenCalledWith({
        name: "Ada King",
        major: null,
        gradYear: 2027,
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
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByText("Use 60 characters or fewer.")).toBeInTheDocument();
    expect(screen.getByLabelText("Display name")).toBeInTheDocument();
    expect(screen.queryByText("Profile saved")).not.toBeInTheDocument();
  });

  it("shows an alert and keeps the form open when saving fails without field errors (US-03 AC2)", async () => {
    saveProfile.mockResolvedValue({ ok: false, status: 0, code: "NETWORK_ERROR" });
    const user = setup();
    await openForm(user);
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
