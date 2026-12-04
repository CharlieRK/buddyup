import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { HostCard } from "@/components/activities/HostCard";

describe("HostCard", () => {
  it("links to the host's profile with initials, name, major and class (US-06 AC1)", () => {
    render(<HostCard host={{ id: "host-1", name: "Kevin Park", major: "BS Computer Science", gradYear: 2028 }} />);
    const link = screen.getByRole("link", { name: /Kevin Park/ });
    expect(link).toHaveAttribute("href", "/users/host-1");
    expect(screen.getByText("KP")).toBeInTheDocument();
    expect(screen.getByText("BS Computer Science, class of 2028")).toBeInTheDocument();
  });

  it("shows only what the host filled in (US-06 AC1)", () => {
    render(<HostCard host={{ id: "h", name: "Mia Chen", major: null, gradYear: 2027 }} />);
    expect(screen.getByText("Class of 2027")).toBeInTheDocument();
  });
});
