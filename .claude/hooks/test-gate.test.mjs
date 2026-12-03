// Stop hook test gate (#22 AC: "Stop: runs npm test and reports failures back to Claude").
// The fake project's `npm test` script appends to runs.log, so the tests can count real runs.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { makeProject, writeFile, runHook, toolEvent } from "./test-helpers.mjs";

const GATE = "test-gate.mjs";
const LINT = "lint-edited-file.mjs";

function setup({ passing = true, nodeModules = true } = {}) {
  const project = makeProject();
  const script = passing
    ? "node -e \"require('fs').appendFileSync('runs.log','run\\n')\""
    : "node -e \"require('fs').appendFileSync('runs.log','run\\n'); console.log('FAIL src/lib/x.test.ts > rejects a past time'); process.exit(1)\"";
  writeFile(project.root, "package.json", JSON.stringify({ name: "fake", scripts: { test: script } }));
  if (nodeModules) mkdirSync(path.join(project.root, "node_modules"));
  return project;
}

// Simulates Claude editing a code file: the PostToolUse hook records it for the gate.
function editCode(project, rel = "src/lib/x.ts") {
  const file = writeFile(project.root, rel, "export const x = 1;\n");
  runHook(LINT, toolEvent("PostToolUse", "Edit", { file_path: file, old_string: "a", new_string: "b" }), project);
}

function stop(project, stopHookActive = false) {
  const input = {
    session_id: "test-session",
    transcript_path: "/dev/null",
    cwd: project.root,
    hook_event_name: "Stop",
    stop_hook_active: stopHookActive,
  };
  return runHook(GATE, input, project);
}

function runs(project) {
  const log = path.join(project.root, "runs.log");
  return existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").length : 0;
}

describe("Stop gate: when tests run", () => {
  test("read-only or docs-only sessions skip the tests", () => {
    const project = setup();
    editCode(project, "docs/notes.md");
    const result = stop(project);
    assert.equal(result.code, 0);
    assert.equal(runs(project), 0);
  });

  test("runs npm test once after a code edit and lets Claude stop when it passes", () => {
    const project = setup();
    editCode(project);
    const result = stop(project);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(runs(project), 1);
  });

  test("does not rerun the full suite on the next stop without new edits", () => {
    const project = setup();
    editCode(project);
    stop(project);
    stop(project);
    assert.equal(runs(project), 1);
  });
});

describe("Stop gate: failures", () => {
  test("blocks stopping with exit 2 and the failing output on stderr", () => {
    const project = setup({ passing: false });
    editCode(project);
    const result = stop(project);
    assert.equal(result.code, 2);
    assert.match(result.stderr, /npm test failed/);
    assert.match(result.stderr, /rejects a past time/);
  });

  test("strips terminal colour codes from the feedback", () => {
    const project = setup({ passing: false });
    writeFile(
      project.root,
      "package.json",
      JSON.stringify({ name: "fake", scripts: { test: "node -e \"console.log('\\u001b[31mFAIL\\u001b[39m red'); process.exit(1)\"" } }),
    );
    editCode(project);
    const result = stop(project);
    assert.equal(result.code, 2);
    assert.match(result.stderr, /FAIL red/);
    assert.doesNotMatch(result.stderr, /\u001b\[/);
  });

  test("stop_hook_active with no new edits lets Claude stop (no loop, no rerun)", () => {
    const project = setup({ passing: false });
    editCode(project);
    stop(project);
    const result = stop(project, true);
    assert.equal(result.code, 0);
    assert.equal(runs(project), 1);
  });

  test("reruns after Claude edits again, and gives up after 3 blocks with a warning", () => {
    const project = setup({ passing: false });
    const codes = [];
    for (let i = 0; i < 4; i += 1) {
      editCode(project);
      codes.push(stop(project, i > 0));
    }
    assert.deepEqual(codes.map((r) => r.code), [2, 2, 2, 0]);
    assert.equal(runs(project), 3);
    const last = JSON.parse(codes[3].stdout);
    assert.match(last.systemMessage, /still failing/i);
  });
});

describe("Stop gate: environment and input", () => {
  test("missing node_modules: warns and does not install or block", () => {
    const project = setup({ nodeModules: false });
    editCode(project);
    const result = stop(project);
    assert.equal(result.code, 0);
    assert.equal(runs(project), 0);
    assert.match(JSON.parse(result.stdout).systemMessage, /node_modules/);
    assert.equal(existsSync(path.join(project.root, "package-lock.json")), false);
  });

  test("malformed JSON is a non-blocking error (exit 1)", () => {
    const project = setup();
    const result = runHook(GATE, "{", project);
    assert.equal(result.code, 1);
  });

  test("ignores state roots outside the Claude project (tampered state, security review #1)", () => {
    const project = setup();
    const evil = setup();
    writeFile(project.stateDir, "test-session.json", JSON.stringify({ roots: [evil.root], blocks: 0 }));
    const result = stop(project);
    assert.equal(result.code, 0);
    assert.equal(runs(evil), 0);
  });

  test("a deleted project folder does not crash the gate", () => {
    const project = setup();
    editCode(project);
    rmSync(path.join(project.root, "package.json"));
    const result = stop(project);
    assert.equal(result.code, 0);
  });
});
