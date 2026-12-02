import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ApiDocsPage from "@/app/(main)/api-docs/page";

// Swagger UI only runs in the browser; the E2E spec checks it renders the operations.
vi.mock("@/app/(main)/api-docs/ApiDocs", () => ({
  ApiDocs: () => <section aria-label="API reference">Swagger UI</section>,
}));

describe("/api-docs page", () => {
  it("renders one h1 in a main landmark (#18 AC2)", () => {
    render(<ApiDocsPage />);
    expect(screen.getByRole("main")).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("API documentation");
  });

  it("links the raw OpenAPI document (#18 AC1)", () => {
    render(<ApiDocsPage />);
    expect(screen.getByRole("link", { name: "openapi.json" })).toHaveAttribute("href", "/api/openapi.json");
  });

  it("shows the interactive reference (#18 AC2)", () => {
    render(<ApiDocsPage />);
    expect(screen.getByRole("region", { name: "API reference" })).toBeInTheDocument();
  });
});
