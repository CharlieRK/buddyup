// PostToolUse code-quality hook (#22 AC: "runs Prettier and ESLint on the edited file").
// ESLint and Prettier are replaced by fake binaries that log their arguments, so the tests
// check exactly what would run, on which file, and with which flags.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, mkdirSync, statSync, symlinkSync } from "node:fs";
import path from "node:path";
import { makeProject, writeFile, runHook, toolEvent } from "./test-helpers.mjs";

const SCRIPT = "lint-edited-file.mjs";

// A fake CLI package (node_modules/<name>/package.json + bin script, like the real ones): appends
// its arguments to <root>/<name>.log, prints a message and exits with FAKE_<NAME>_EXIT (default 0).
// The hook runs it with `node <bin>`, never through a shell (security review #3).
function fakeBin(root, name) {
  const envVar = `FAKE_${name.toUpperCase()}_EXIT`;
  writeFile(root, `node_modules/${name}/package.json`, JSON.stringify({ name, bin: { [name]: "./bin/cli.js" } }));
  writeFile(
    root,
    `node_modules/${name}/bin/cli.js`,
    `const fs = require("fs");
const args = process.argv.slice(2).join(" ");
fs.appendFileSync(${JSON.stringify(root)} + "/${name}.log", args + "\\n");
console.log("${name} says: problem in " + args);
process.exit(Number(process.env.${envVar} || 0));
`,
  );
}

function setup({ eslint = true, prettier = true, prettierConfig = true } = {}) {
  const project = makeProject();
  writeFile(project.root, "package.json", '{ "name": "fake", "scripts": { "test": "true" } }');
  if (eslint) fakeBin(project.root, "eslint");
  if (prettier) fakeBin(project.root, "prettier");
  if (prettierConfig) writeFile(project.root, ".prettierrc.json", "{}");
  return project;
}

function edited(project, relPath, env = {}, tool = "Edit") {
  const file = path.join(project.root, relPath);
  writeFile(project.root, relPath, "export const a = 1;\n");
  const input = tool === "Write" ? { file_path: file, content: "x" } : { file_path: file, old_string: "a", new_string: "b" };
  return runHook(SCRIPT, toolEvent("PostToolUse", tool, input, { tool_response: { filePath: file } }), {
    ...project,
    env,
  });
}

function calls(root, name) {
  const log = path.join(root, `${name}.log`);
  return existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
}

describe("PostToolUse lint: which files", () => {
  test("runs ESLint and Prettier --check on only the edited file", () => {
    const project = setup();
    const result = edited(project, "src/lib/thing.ts");
    assert.equal(result.code, 0, result.stderr);
    const file = path.join(project.root, "src/lib/thing.ts");
    assert.deepEqual(calls(project.root, "eslint"), [`--no-warn-ignored -- ${file}`]);
    assert.deepEqual(calls(project.root, "prettier"), [`--check ${file}`]);
  });

  test("never runs Prettier with --write (does not change files by itself)", () => {
    const project = setup();
    edited(project, "src/components/Card.tsx", {}, "Write");
    for (const line of calls(project.root, "prettier")) assert.doesNotMatch(line, /--write/);
  });

  test("skips non-code files such as Markdown", () => {
    const project = setup();
    const result = edited(project, "docs/notes.md");
    assert.equal(result.code, 0);
    assert.deepEqual(calls(project.root, "eslint"), []);
    assert.deepEqual(calls(project.root, "prettier"), []);
  });

  test("checks CSS and JSON with Prettier only", () => {
    const project = setup();
    edited(project, "src/app/globals.css");
    assert.deepEqual(calls(project.root, "eslint"), []);
    assert.equal(calls(project.root, "prettier").length, 1);
  });

  test("skips files under node_modules and generated code", () => {
    const project = setup();
    edited(project, "node_modules/pkg/index.js");
    edited(project, "src/generated/prisma/client.ts");
    assert.deepEqual(calls(project.root, "eslint"), []);
  });

  test("skips files outside the Claude project even if they have their own node_modules (security review #2)", () => {
    const project = setup();
    const outside = setup();
    const file = writeFile(outside.root, "src/a.ts", "x");
    const result = runHook(SCRIPT, toolEvent("PostToolUse", "Write", { file_path: file, content: "x" }), project);
    assert.equal(result.code, 0);
    assert.deepEqual(calls(outside.root, "eslint"), []);
    assert.deepEqual(readdirSync(project.stateDir), []);
  });

  test("skips files outside any npm project", () => {
    const project = setup();
    const outside = makeProject();
    const file = writeFile(outside.root, "loose.ts", "x");
    const result = runHook(SCRIPT, toolEvent("PostToolUse", "Write", { file_path: file, content: "x" }), project);
    assert.equal(result.code, 0);
    assert.deepEqual(calls(project.root, "eslint"), []);
  });
});

describe("PostToolUse lint: feedback", () => {
  test("ESLint errors exit 2 and send the output to Claude", () => {
    const project = setup();
    const result = edited(project, "src/lib/thing.ts", { FAKE_ESLINT_EXIT: "1" });
    assert.equal(result.code, 2);
    assert.match(result.stderr, /ESLint/);
    assert.match(result.stderr, /eslint says: problem/);
    assert.match(result.stderr, /src\/lib\/thing\.ts/);
  });

  test("Prettier differences exit 2 with a fix hint", () => {
    const project = setup();
    const result = edited(project, "src/lib/thing.ts", { FAKE_PRETTIER_EXIT: "1" });
    assert.equal(result.code, 2);
    assert.match(result.stderr, /Prettier/);
    assert.match(result.stderr, /prettier --write/);
  });

  test("skips Prettier when the project has no Prettier config yet", () => {
    const project = setup({ prettierConfig: false });
    const result = edited(project, "src/lib/thing.ts");
    assert.equal(result.code, 0);
    assert.deepEqual(calls(project.root, "prettier"), []);
    assert.equal(calls(project.root, "eslint").length, 1);
  });

  test("accepts a prettier key in package.json as config", () => {
    const project = setup({ prettierConfig: false });
    writeFile(project.root, "package.json", '{ "name": "fake", "prettier": {} }');
    edited(project, "src/lib/thing.ts");
    assert.equal(calls(project.root, "prettier").length, 1);
  });

  test("does not install anything when ESLint or Prettier are missing", () => {
    const project = setup({ eslint: false, prettier: false });
    const result = edited(project, "src/lib/thing.ts");
    assert.equal(result.code, 0, result.stderr);
    assert.equal(existsSync(path.join(project.root, "package-lock.json")), false);
  });

  test("malformed JSON is a non-blocking error (exit 1)", () => {
    const project = setup();
    const result = runHook(SCRIPT, "nope", project);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /could not read/i);
  });
});

describe("PostToolUse lint: records code edits for the Stop hook", () => {
  test("a code edit marks the session as needing tests", () => {
    const project = setup();
    edited(project, "src/lib/thing.ts");
    const files = readdirSync(project.stateDir);
    assert.equal(files.length, 1);
    const state = JSON.parse(readFileSync(path.join(project.stateDir, files[0]), "utf8"));
    assert.deepEqual(state.roots, [project.root]);
  });

  test("a docs-only edit does not", () => {
    const project = setup();
    edited(project, "docs/notes.md");
    assert.deepEqual(readdirSync(project.stateDir), []);
  });

  test("an unsafe session_id cannot write outside the state folder", () => {
    const project = setup();
    const file = writeFile(project.root, "src/a.ts", "x");
    mkdirSync(path.join(project.stateDir, "inner"));
    const dir = path.join(project.stateDir, "inner");
    runHook(
      SCRIPT,
      toolEvent("PostToolUse", "Write", { file_path: file, content: "x" }, { session_id: "../../escape" }),
      { ...project, stateDir: dir },
    );
    assert.deepEqual(readdirSync(project.stateDir).sort(), ["inner"]);
    assert.equal(readdirSync(dir).length, 1);
  });

  test("creates the state folder private to the user (0700)", () => {
    const project = setup();
    const dir = path.join(project.root, "fresh-state");
    const file = writeFile(project.root, "src/a.ts", "x");
    runHook(SCRIPT, toolEvent("PostToolUse", "Write", { file_path: file, content: "x" }), { ...project, stateDir: dir });
    assert.equal(statSync(dir).mode & 0o777, 0o700);
  });

  test("refuses a state folder that is a symlink (security review #1)", () => {
    const project = setup();
    const target = path.join(project.root, "elsewhere");
    mkdirSync(target);
    const link = path.join(project.root, "linked-state");
    symlinkSync(target, link);
    const file = writeFile(project.root, "src/a.ts", "x");
    runHook(SCRIPT, toolEvent("PostToolUse", "Write", { file_path: file, content: "x" }), { ...project, stateDir: link });
    assert.deepEqual(readdirSync(target), []);
  });
});
