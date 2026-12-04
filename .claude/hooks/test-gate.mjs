#!/usr/bin/env node
// Stop hook test gate (#22). If Claude edited code files in this session (recorded by
// lint-edited-file.mjs), run `npm test` once before Claude finishes. Failing tests block the
// stop (exit 2) and the output goes back to Claude.
// Loop protection:
//   - no code edits since the last run -> no run (docs-only and read-only turns skip tests);
//   - stop_hook_active with no new edits -> allow the stop (official guidance);
//   - after MAX_BLOCKS consecutive blocks -> allow the stop and warn the user.
// Never installs dependencies, connects to a database, or deploys.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { readHookInput, loadState, saveState, clearState, tail, projectDir, isInside, realPath } from "./lib.mjs";

const MAX_BLOCKS = 3;

function allowWithMessage(message) {
  process.stdout.write(JSON.stringify({ systemMessage: message }));
  process.exit(0);
}

function npmTest(root) {
  const result = spawnSync("npm", ["test"], {
    cwd: root,
    encoding: "utf8",
    shell: process.platform === "win32",
    timeout: 240_000,
    env: { ...process.env, CI: "true", FORCE_COLOR: "0", NO_COLOR: "1" },
  });
  return { ok: result.status === 0, output: `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ? String(result.error) : ""}` };
}

const input = readHookInput();
if (!input) {
  process.stderr.write("test-gate hook: could not read the hook input as JSON; skipped.\n");
  process.exit(1);
}

const sessionId = input.session_id;
const state = loadState(sessionId);
if (state.roots.length === 0) process.exit(0);

const blocks = input.stop_hook_active === true ? state.blocks : 0;
if (blocks >= MAX_BLOCKS) {
  clearState(sessionId);
  allowWithMessage(`Test gate (#22): tests are still failing after ${MAX_BLOCKS} attempts. Stopping anyway; run \`npm test\` yourself.`);
}

const warnings = [];
const failures = [];
const project = projectDir(input);
for (const root of state.roots) {
  // Only ever test inside the checkout Claude Code was started in (security review #1).
  if (!isInside(project, realPath(root))) continue;
  if (!existsSync(path.join(root, "package.json"))) continue;
  if (!existsSync(path.join(root, "node_modules"))) {
    warnings.push(`Test gate (#22): skipped npm test in ${root} because node_modules is missing. Run \`npm ci\` yourself; the hook never installs.`);
    continue;
  }
  const result = npmTest(root);
  if (!result.ok) failures.push(`npm test failed in ${root}:\n${tail(result.output)}`);
}

if (failures.length > 0) {
  saveState(sessionId, { roots: [], blocks: blocks + 1 });
  process.stderr.write(
    `BuddyUp Stop hook (#22): you changed code and the tests fail. Fix the code (never weaken or delete a test, AGENTS.md section 4.1), then finish.\n\n${failures.join("\n\n")}\n`,
  );
  process.exit(2);
}

clearState(sessionId);
if (warnings.length > 0) allowWithMessage(warnings.join("\n"));
process.exit(0);
