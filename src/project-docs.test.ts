// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Vitest runs from the repository root, where these files live.
const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

const IMPORTS = ["AGENTS.md", "docs/architecture.md", "docs/testing.md", "docs/security.md"];

// CLAUDE.md loads in every session together with its imports, so it has to stay short (#21).
const MAX_CLAUDE_MD_LINES = 60;

function importsOf(markdown: string) {
  return markdown
    .split("\n")
    .filter((line) => /^@\S+$/.test(line.trim()))
    .map((line) => line.trim().slice(1));
}

// Lines long enough that a match means copied text, not a shared heading or a short list item.
function substantialLines(markdown: string) {
  return markdown
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length >= 60 && !line.startsWith("|") && !line.startsWith("```"));
}

describe("CLAUDE.md", () => {
  it("imports AGENTS.md and the architecture, testing and security docs (#21 AC1)", () => {
    expect(importsOf(read("CLAUDE.md"))).toEqual(IMPORTS);
  });

  it("imports only files that exist (#21 AC1)", () => {
    for (const file of importsOf(read("CLAUDE.md"))) {
      expect(existsSync(path.join(process.cwd(), file)), file).toBe(true);
    }
  });

  it(`stays short: at most ${MAX_CLAUDE_MD_LINES} lines (#21 AC1)`, () => {
    expect(read("CLAUDE.md").trimEnd().split("\n").length).toBeLessThanOrEqual(MAX_CLAUDE_MD_LINES);
  });
});

describe("docs split out of AGENTS.md", () => {
  it("keeps the architecture subsections under their AGENTS.md numbers (#21 AC2)", () => {
    const doc = read("docs/architecture.md");
    for (const heading of ["2.1 Folder structure", "2.2 Layering rules", "2.3 API conventions"]) {
      expect(doc).toContain(`## ${heading}`);
    }
  });

  it("keeps the testing subsections under their AGENTS.md numbers (#21 AC2)", () => {
    const doc = read("docs/testing.md");
    for (const heading of ["4.1 The loop", "4.2 What to test where"]) {
      expect(doc).toContain(`## ${heading}`);
    }
  });

  it("points AGENTS.md sections 2 and 4 at the split-out files (#21 AC2)", () => {
    const agents = read("AGENTS.md");
    expect(agents).toMatch(/## 2\. Architecture[\s\S]*?docs\/architecture\.md[\s\S]*?## 3\./);
    expect(agents).toMatch(/## 4\. Testing strategy[\s\S]*?docs\/testing\.md[\s\S]*?## 5\./);
  });

  it("doesn't duplicate their text in AGENTS.md or CLAUDE.md (#21 AC2)", () => {
    const rest = read("AGENTS.md") + read("CLAUDE.md");
    for (const file of ["docs/architecture.md", "docs/testing.md"]) {
      const copied = substantialLines(read(file)).filter((line) => rest.includes(line));
      expect(copied, file).toEqual([]);
    }
  });
});

describe("docs/security.md", () => {
  it("covers every OWASP Top 10 category for BuddyUp (#21 AC3)", () => {
    const doc = read("docs/security.md");
    for (let n = 1; n <= 10; n++) {
      expect(doc).toMatch(new RegExp(`^### A${String(n).padStart(2, "0")} `, "m"));
    }
  });
});
