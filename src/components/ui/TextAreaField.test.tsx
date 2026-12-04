import { useState, type ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TextAreaField } from "@/components/ui/TextAreaField";

function Controlled(props: Partial<ComponentProps<typeof TextAreaField>>) {
  const [value, setValue] = useState(props.value ?? "");
  return (
    <TextAreaField
      label="Message"
      name="message"
      {...props}
      value={value}
      onChange={(event) => setValue(event.target.value)}
    />
  );
}

describe("TextAreaField", () => {
  it("associates the visible label with the textarea (US-07 AC1)", () => {
    render(<Controlled />);
    const textarea = screen.getByLabelText("Message");
    expect(textarea.tagName).toBe("TEXTAREA");
    expect(textarea).toHaveAttribute("name", "message");
  });

  it("accepts typed input and reports changes (US-07 AC1)", async () => {
    render(<Controlled />);
    const textarea = screen.getByLabelText("Message");
    await userEvent.type(textarea, "I can bring a ball");
    expect(textarea).toHaveValue("I can bring a ball");
  });

  it("links the hint to the textarea with aria-describedby (US-07 AC1)", () => {
    render(<Controlled hint="The host sees this" />);
    expect(screen.getByLabelText("Message")).toHaveAccessibleDescription("The host sees this");
  });

  it("links the error, marks the textarea invalid and announces it (US-07 AC1)", () => {
    render(<Controlled error="Use 200 characters or fewer." />);
    const textarea = screen.getByLabelText("Message");
    expect(textarea).toHaveAttribute("aria-invalid", "true");
    expect(textarea).toHaveAccessibleDescription("Use 200 characters or fewer.");
    expect(screen.getByRole("alert")).toHaveTextContent("Use 200 characters or fewer.");
  });

  it("has no alert and is not invalid without an error (US-07 AC1)", () => {
    render(<Controlled />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Message")).not.toHaveAttribute("aria-invalid", "true");
  });

  it("shows a live character counter when maxLength is given (US-07 AC1)", async () => {
    render(<Controlled maxLength={200} />);
    expect(screen.getByText("0/200")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Message"), "hello");
    expect(screen.getByText("5/200")).toBeInTheDocument();
  });

  it("includes the counter in the accessible description (US-07 AC1)", () => {
    render(<Controlled maxLength={200} value="hey" hint="The host sees this" />);
    const textarea = screen.getByLabelText("Message");
    expect(textarea).toHaveAccessibleDescription(expect.stringContaining("3/200"));
    expect(textarea).toHaveAccessibleDescription(expect.stringContaining("The host sees this"));
  });

  it("sets the maxLength attribute so the browser stops typing at the limit (US-07 AC1)", async () => {
    render(<Controlled maxLength={5} />);
    const textarea = screen.getByLabelText("Message");
    expect(textarea).toHaveAttribute("maxlength", "5");
    await userEvent.type(textarea, "abcdefgh");
    expect(textarea).toHaveValue("abcde");
  });

  it("shows no counter without maxLength (US-07 AC1)", () => {
    render(<Controlled value="abc" />);
    expect(screen.queryByText(/^\d+\/\d+$/)).not.toBeInTheDocument();
  });

  it("applies the rows prop (US-07 AC1)", () => {
    render(<Controlled rows={6} />);
    expect(screen.getByLabelText("Message")).toHaveAttribute("rows", "6");
  });

  it("can be disabled (US-07 AC1)", async () => {
    render(<Controlled disabled />);
    const textarea = screen.getByLabelText("Message");
    expect(textarea).toBeDisabled();
    await userEvent.type(textarea, "nope");
    expect(textarea).toHaveValue("");
  });

  it("gives two fields distinct ids (US-07 AC1)", () => {
    render(
      <>
        <TextAreaField label="First" name="a" value="" onChange={() => {}} />
        <TextAreaField label="Second" name="b" value="" onChange={() => {}} />
      </>,
    );
    expect(screen.getByLabelText("First").id).not.toBe(screen.getByLabelText("Second").id);
  });
});
