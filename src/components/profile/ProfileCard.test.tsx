import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ProfileCard } from "@/components/profile/ProfileCard";

const PROFILE = { name: "Ada Lovelace", major: "Mathematics", gradYear: 2027, interests: ["Chess", "Hiking"] };

describe("ProfileCard (US-03 AC1, AC3)", () => {
  it("shows the name as a heading, the major, the class year and the interests as a list", () => {
    render(<ProfileCard profile={PROFILE} />);
    expect(screen.getByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument();
    expect(screen.getByText("Mathematics")).toBeInTheDocument();
    expect(screen.getByText("Class of 2027")).toBeInTheDocument();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual(["Chess", "Hiking"]);
  });

  it("shows an initials avatar hidden from assistive technology", () => {
    render(<ProfileCard profile={PROFILE} />);
    expect(screen.getByText("AL").closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("renders without major, graduation year or interests", () => {
    render(<ProfileCard profile={{ name: "Grace", major: null, gradYear: null, interests: [] }} />);
    expect(screen.getByRole("heading", { name: "Grace" })).toBeInTheDocument();
    expect(screen.queryByText(/Class of/)).not.toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("null");
  });
});
