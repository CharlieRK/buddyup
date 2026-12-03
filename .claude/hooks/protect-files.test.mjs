// PreToolUse safety guard (#22 AC: "blocks edits to .env* (except .env.example) and to applied
// files in prisma/migrations/"). Exit 0 = allow, exit 2 = block with the reason on stderr.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { symlinkSync, rmSync } from "node:fs";
import path from "node:path";
import {
  makeProject,
  writeFile,
  runHook,
  toolEvent,
  initGitRepo,
  git,
} from "./test-helpers.mjs";

const SCRIPT = "protect-files.mjs";
const CANARY = "CANARY_SECRET_VALUE_do_not_print";
const MIGRATION = "prisma/migrations/20261120000000_init/migration.sql";

function edit(root, filePath, tool = "Edit") {
  const input =
    tool === "Write"
      ? { file_path: filePath, content: "x" }
      : tool === "NotebookEdit"
        ? { notebook_path: filePath, new_source: "x" }
        : { file_path: filePath, old_string: "a", new_string: "b" };
  return runHook(SCRIPT, toolEvent("PreToolUse", tool, input, { cwd: root }), { root });
}

function assertBlocked(result, pattern) {
  assert.equal(result.code, 2, `expected exit 2, got ${result.code}: ${result.stderr}`);
  assert.match(result.stderr, pattern);
  assert.doesNotMatch(result.stderr + result.stdout, new RegExp(CANARY));
}

function assertAllowed(result) {
  assert.equal(result.code, 0, `expected exit 0, got ${result.code}: ${result.stderr}`);
}

describe("PreToolUse guard: .env files", () => {
  test("allows a normal source edit", () => {
    const { root } = makeProject();
    assertAllowed(edit(root, path.join(root, "src/app/page.tsx")));
  });

  test("allows editing .env.example", () => {
    const { root } = makeProject();
    writeFile(root, ".env.example", "DATABASE_URL=\n");
    assertAllowed(edit(root, path.join(root, ".env.example")));
    assertAllowed(edit(root, path.join(root, ".env.example"), "Write"));
  });

  test("blocks Edit and Write of the real .env without printing its contents", () => {
    const { root } = makeProject();
    writeFile(root, ".env", `AUTH_SECRET=${CANARY}\n`);
    assertBlocked(edit(root, path.join(root, ".env")), /\.env/);
    assertBlocked(edit(root, path.join(root, ".env"), "Write"), /\.env/);
    assertBlocked(edit(root, path.join(root, ".env"), "MultiEdit"), /\.env/);
  });

  test("blocks creating a new .env file", () => {
    const { root } = makeProject();
    assertBlocked(edit(root, path.join(root, ".env"), "Write"), /\.env/);
  });

  for (const name of [".env.local", ".env.production", ".env.development.local", ".envrc", ".env.example.local"]) {
    test(`blocks ${name}`, () => {
      const { root } = makeProject();
      assertBlocked(edit(root, path.join(root, name), "Write"), /\.env/);
    });
  }

  test("blocks .env files in subfolders (e.g. mobile/.env)", () => {
    const { root } = makeProject();
    assertBlocked(edit(root, path.join(root, "mobile/.env"), "Write"), /\.env/);
  });

  test("normalizes relative and dot-dot paths before checking", () => {
    const { root } = makeProject();
    assertBlocked(edit(root, ".env", "Write"), /\.env/);
    assertBlocked(edit(root, "./src/../.env", "Write"), /\.env/);
    assertBlocked(edit(root, path.join(root, "src", "..", ".env.local"), "Write"), /\.env/);
  });

  test("is case-insensitive (macOS and Windows file systems are)", () => {
    const { root } = makeProject();
    assertBlocked(edit(root, path.join(root, ".ENV"), "Write"), /\.env/i);
    assertBlocked(edit(root, path.join(root, ".Env.Local"), "Write"), /\.env/i);
  });

  test("blocks a symlink that points at .env", () => {
    const { root } = makeProject();
    writeFile(root, ".env", `AUTH_SECRET=${CANARY}\n`);
    symlinkSync(path.join(root, ".env"), path.join(root, "notes.txt"));
    assertBlocked(edit(root, path.join(root, "notes.txt"), "Write"), /\.env/);
  });

  test("blocks a dangling symlink whose target would be .env (security review #4)", () => {
    const { root } = makeProject();
    symlinkSync(path.join(root, ".env"), path.join(root, "notes.txt"));
    assertBlocked(edit(root, path.join(root, "notes.txt"), "Write"), /\.env/);
  });

  test("blocks a dangling symlink into a migration folder", () => {
    const { root } = makeProject();
    writeFile(root, MIGRATION, "CREATE TABLE x();\n");
    symlinkSync(path.join(root, "prisma/migrations/20261120000000_init/extra.sql"), path.join(root, "link.sql"));
    assertBlocked(edit(root, path.join(root, "link.sql"), "Write"), /migration/i);
  });

  test("does not flag files that merely contain 'env' in their name", () => {
    const { root } = makeProject();
    assertAllowed(edit(root, path.join(root, "src/lib/env.ts"), "Write"));
    assertAllowed(edit(root, path.join(root, "docs/environment.md"), "Write"));
    assertAllowed(edit(root, path.join(root, "src/my.env.ts"), "Write"));
  });

  test("checks NotebookEdit's notebook_path too", () => {
    const { root } = makeProject();
    assertBlocked(edit(root, path.join(root, ".env"), "NotebookEdit"), /\.env/);
  });

  test("checks every path field, not just the first one (security review #7)", () => {
    const { root } = makeProject();
    const input = { file_path: path.join(root, "a.ipynb"), notebook_path: path.join(root, ".env"), new_source: "x" };
    const result = runHook(SCRIPT, toolEvent("PreToolUse", "NotebookEdit", input, { cwd: root }), { root });
    assertBlocked(result, /\.env/);
  });
});

describe("PreToolUse guard: Prisma migrations", () => {
  test("blocks editing an existing migration.sql", () => {
    const { root } = makeProject();
    writeFile(root, MIGRATION, "CREATE TABLE x();\n");
    assertBlocked(edit(root, path.join(root, MIGRATION)), /migration/i);
    assertBlocked(edit(root, path.join(root, MIGRATION), "Write"), /new migration/i);
  });

  test("blocks migration_lock.toml", () => {
    const { root } = makeProject();
    writeFile(root, "prisma/migrations/migration_lock.toml", 'provider = "postgresql"\n');
    assertBlocked(edit(root, path.join(root, "prisma/migrations/migration_lock.toml")), /migration_lock/);
  });

  test("allows creating a brand-new migration folder", () => {
    const { root } = makeProject();
    writeFile(root, MIGRATION, "CREATE TABLE x();\n");
    const next = path.join(root, "prisma/migrations/20261201000000_add_reports/migration.sql");
    assertAllowed(edit(root, next, "Write"));
  });

  test("blocks adding a file inside an already existing migration folder", () => {
    const { root } = makeProject();
    writeFile(root, MIGRATION, "CREATE TABLE x();\n");
    const extra = path.join(root, "prisma/migrations/20261120000000_init/extra.sql");
    assertBlocked(edit(root, extra, "Write"), /migration/i);
  });

  test("blocks re-creating a committed migration that was deleted from disk", () => {
    const { root } = makeProject();
    initGitRepo(root);
    writeFile(root, MIGRATION, "CREATE TABLE x();\n");
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "init");
    rmSync(path.join(root, "prisma/migrations/20261120000000_init"), { recursive: true });
    assertBlocked(edit(root, path.join(root, MIGRATION), "Write"), /migration/i);
  });

  test("normalizes dot-dot paths for migrations too", () => {
    const { root } = makeProject();
    writeFile(root, MIGRATION, "CREATE TABLE x();\n");
    const sneaky = path.join(root, "prisma/schema/../migrations/20261120000000_init/migration.sql");
    assertBlocked(edit(root, sneaky, "Write"), /migration/i);
  });

  // On a case-sensitive file system (Linux) "Prisma/Migrations" is a different folder.
  test("matches migration paths case-insensitively", { skip: process.platform === "linux" }, () => {
    const { root } = makeProject();
    writeFile(root, MIGRATION, "CREATE TABLE x();\n");
    const upper = path.join(root, "Prisma/Migrations/20261120000000_init/migration.sql");
    assertBlocked(edit(root, upper, "Write"), /migration/i);
  });

  test("allows editing prisma/schema.prisma", () => {
    const { root } = makeProject();
    writeFile(root, "prisma/schema.prisma", "// schema\n");
    assertAllowed(edit(root, path.join(root, "prisma/schema.prisma")));
  });
});

describe("PreToolUse guard: input handling", () => {
  test("ignores tools that are not file edits (Bash is outside this hook's scope)", () => {
    const { root } = makeProject();
    const result = runHook(SCRIPT, toolEvent("PreToolUse", "Bash", { command: "echo hi > .env" }), { root });
    assertAllowed(result);
  });

  test("fails closed on malformed JSON", () => {
    const { root } = makeProject();
    const result = runHook(SCRIPT, "{not json", { root });
    assert.equal(result.code, 2);
    assert.match(result.stderr, /could not read/i);
  });

  test("matches git paths literally, so a * in a new folder name is not read as a glob (security review #6)", () => {
    const { root } = makeProject();
    initGitRepo(root);
    writeFile(root, MIGRATION, "CREATE TABLE x();\n");
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "init");
    const glob = path.join(root, "prisma/migrations/2026*/new.sql");
    assertAllowed(edit(root, glob, "Write"));
  });

  test("fails closed when an edit tool has no file path", () => {
    const { root } = makeProject();
    const result = runHook(SCRIPT, toolEvent("PreToolUse", "Write", { content: "x" }), { root });
    assert.equal(result.code, 2);
    assert.match(result.stderr, /file path/i);
  });
});
