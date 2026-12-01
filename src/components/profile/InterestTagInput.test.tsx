import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InterestTagInput } from "@/components/profile/InterestTagInput";

// Controlled harness so several adds and removes build on each other, like in the real form.
function Harness({ initial, onChange, error }: { initial: string[]; onChange: (next: string[]) => void; error?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <InterestTagInput
      value={value}
      error={error}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

function setup(initial: string[] = [], error?: string) {
  const onChange = vi.fn<(next: string[]) => void>();
  render(<Harness initial={initial} onChange={onChange} error={error} />);
  return { onChange, user: userEvent.setup(), input: screen.getByLabelText("Interests") };
}

describe("InterestTagInput (US-03 AC1)", () => {
  it("shows a labelled Interests input, an Add interest button and the count", () => {
    setup(["Chess"]);
    expect(screen.getByRole("textbox", { name: "Interests" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Add interest" })).toBeEnabled();
    expect(screen.getByText("1 of 5")).toBeInTheDocument();
  });

  it("adds a trimmed tag with the Add interest button and clears the input", async () => {
    const { onChange, user, input } = setup(["Chess"]);
    await user.type(input, "  Hiking  ");
    await user.click(screen.getByRole("button", { name: "Add interest" }));
    expect(onChange).toHaveBeenLastCalledWith(["Chess", "Hiking"]);
    expect(input).toHaveValue("");
    expect(screen.getByText("2 of 5")).toBeInTheDocument();
  });

  it("adds a tag on Enter without submitting the surrounding form", async () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const onChange = vi.fn<(next: string[]) => void>();
    render(
      <form onSubmit={onSubmit}>
        <Harness initial={[]} onChange={onChange} />
      </form>,
    );
    await userEvent.setup().type(screen.getByLabelText("Interests"), "Chess{Enter}");
    expect(onChange).toHaveBeenLastCalledWith(["Chess"]);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("ignores empty text and case-insensitive duplicates", async () => {
    const { onChange, user, input } = setup(["Chess"]);
    for (const text of ["   ", "chess", " CHESS "]) {
      await user.clear(input);
      await user.type(input, `${text}{Enter}`);
      await user.click(screen.getByRole("button", { name: "Add interest" }));
    }
    expect(onChange).not.toHaveBeenCalled();
  });

  it("removes a tag with its Remove <tag> button (US-03 AC2)", async () => {
    const { onChange, user } = setup(["Chess", "Hiking"]);
    await user.click(screen.getByRole("button", { name: "Remove Chess" }));
    expect(onChange).toHaveBeenLastCalledWith(["Hiking"]);
    expect(screen.queryByRole("button", { name: "Remove Chess" })).not.toBeInTheDocument();
  });

  it("disables the input and Add interest at 5 of 5", () => {
    setup(["a", "b", "c", "d", "e"]);
    expect(screen.getByLabelText("Interests")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add interest" })).toBeDisabled();
    expect(screen.getByText("5 of 5")).toBeVisible();
  });

  it("shows an error linked to the input", () => {
    const { input } = setup([], "Pick up to 5 interests.");
    expect(screen.getByText("Pick up to 5 interests.")).toBeInTheDocument();
    expect(input).toHaveAccessibleDescription(expect.stringContaining("Pick up to 5 interests."));
  });
});
