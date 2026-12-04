import { use } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import Home from "@/app/page";

// The signed-in check reads the session at request time; here it never resolves, so the test sees
// the static page (Cache Components keeps it behind its own Suspense boundary).
const pending = new Promise<never>(() => {});
vi.mock("@/components/landing/SignedInRedirect", () => ({
  SignedInRedirect: function PendingRedirect() {
    use(pending);
    return null;
  },
}));

function renderHome() {
  return render(<Home />);
}

describe("landing page /", () => {
  it("shows one h1 with the value proposition (#54 AC1)", () => {
    renderHome();
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Got a plan? Find people to do it with.");
    expect(
      screen.getByText(
        "Post anything from a pickup game to a ramen run and see who’s in. Only Northeastern students can join.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the three-step how it works in order (#54 AC1)", () => {
    renderHome();
    const steps = screen.getByRole("region", { name: "How it works" });
    expect(
      within(steps)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(["Post what you’re doing", "Students ask to join", "Meet up"]);
    expect(within(steps).getByText("A title, a time, a place, and how many people you want.")).toBeInTheDocument();
    expect(within(steps).getByText("You see who they are and choose who comes along.")).toBeInTheDocument();
    expect(within(steps).getByText("Sort out the details in the group chat, then go.")).toBeInTheDocument();
  });

  it("sends the main button to /signup and the second one to /explore (#54 AC2)", () => {
    renderHome();
    const main = screen.getByRole("main");
    expect(within(main).getByRole("link", { name: "Sign up with school email" })).toHaveAttribute("href", "/signup");
    expect(within(main).getByRole("link", { name: "Browse activities" })).toHaveAttribute("href", "/explore");
  });

  it("has a header and a main landmark (#54 AC4)", () => {
    renderHome();
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("shows the seat-grid illustration with its caption (#54 AC1)", () => {
    renderHome();
    expect(screen.getByText("Every dot is a seat. Blue is taken, yellow is you.")).toBeInTheDocument();
  });
});
