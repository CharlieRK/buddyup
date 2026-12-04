import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Field } from "@/components/ui/Field";

describe("Field", () => {
  it("associates the visible label with the input", () => {
    render(<Field label="Title" name="title" />);
    expect(screen.getByLabelText("Title")).toHaveAttribute("name", "title");
  });

  it("accepts typed input", async () => {
    render(<Field label="Title" name="title" />);
    const input = screen.getByLabelText("Title");
    await userEvent.type(input, "Pickup soccer");
    expect(input).toHaveValue("Pickup soccer");
  });

  it("links the hint to the input with aria-describedby", () => {
    render(<Field label="Title" name="title" hint="Up to 80 characters" />);
    expect(screen.getByLabelText("Title")).toHaveAccessibleDescription("Up to 80 characters");
  });

  it("links the error to the input and marks it invalid", () => {
    render(<Field label="Email" name="email" error="Use your @northeastern.edu email address." />);
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Use your @northeastern.edu email address.");
  });

  it("announces the error with role=alert", () => {
    render(<Field label="Email" name="email" error="Add where you'll meet." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Add where you'll meet.");
  });

  it("describes the input by both hint and error when both exist", () => {
    render(<Field label="Email" name="email" hint="Campus email" error="Required" />);
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Campus email Required");
  });

  it("has no alert and is not invalid without an error", () => {
    render(<Field label="Email" name="email" />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).not.toHaveAttribute("aria-invalid", "true");
  });

  it("gives two fields distinct ids", () => {
    render(
      <>
        <Field label="First" name="a" />
        <Field label="Second" name="b" />
      </>,
    );
    expect(screen.getByLabelText("First").id).not.toBe(screen.getByLabelText("Second").id);
  });
});
