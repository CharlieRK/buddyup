import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@/components/ui/Button";

describe("Button", () => {
  it("renders a button with its label and defaults to type=button", () => {
    render(<Button>Post activity</Button>);
    const button = screen.getByRole("button", { name: "Post activity" });
    expect(button).toHaveAttribute("type", "button");
  });

  it("calls onClick when pressed", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Send request</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders the primary, secondary and danger variants", () => {
    render(
      <>
        <Button variant="primary">Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="danger">Danger</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Primary" })).toHaveClass("bg-primary", "text-primary-ink");
    expect(screen.getByRole("button", { name: "Secondary" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Danger" })).toHaveClass("bg-danger");
  });

  it("does not fire onClick when disabled", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Full
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Full" });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("in the loading state sets aria-busy and ignores clicks", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Create account
      </Button>,
    );
    const button = screen.getByRole("button", { name: /create account/i });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("is not busy by default", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).not.toHaveAttribute("aria-busy", "true");
  });

  it("keeps a minimum 44px height and a visible focus ring", () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveClass("min-h-11");
    expect(button.className).toContain("focus-visible:");
  });
});
