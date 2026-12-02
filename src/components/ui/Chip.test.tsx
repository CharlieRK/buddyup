import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Chip } from "@/components/ui/Chip";

describe("Chip", () => {
  it("is a button named by its label with aria-pressed reflecting selection (US-04 AC2)", () => {
    const { rerender } = render(<Chip label="Food" color="#E07A1F" selected={false} onClick={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Food" })).toHaveAttribute("aria-pressed", "false");
    rerender(<Chip label="Food" color="#E07A1F" selected onClick={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Food" })).toHaveAttribute("aria-pressed", "true");
  });

  it("calls onClick when pressed (US-04 AC2)", async () => {
    const onClick = vi.fn();
    render(<Chip label="Study" color="#7A4FD6" selected={false} onClick={onClick} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Study" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does not submit a surrounding form (US-04 AC2)", () => {
    render(<Chip label="Study" color="#7A4FD6" selected={false} onClick={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Study" })).toHaveAttribute("type", "button");
  });
});
