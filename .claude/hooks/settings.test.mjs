// #22 AC: "Hooks are defined in .claude/settings.json (committed)". Checks the file follows the
// official hooks schema (event -> [{ matcher, hooks: [{ type: "command", command, timeout }] }])
// and that every command points at a script that exists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { HOOKS_DIR } from "./test-helpers.mjs";

const settings = JSON.parse(readFileSync(path.join(HOOKS_DIR, "..", "settings.json"), "utf8"));

function handlers(event) {
  const groups = settings.hooks?.[event];
  assert.ok(Array.isArray(groups) && groups.length > 0, `${event} is configured`);
  return groups;
}

function scriptOf(command) {
  const match = command.match(/^node "\$CLAUDE_PROJECT_DIR\/\.claude\/hooks\/([a-z-]+\.mjs)"$/);
  assert.ok(match, `command uses the quoted $CLAUDE_PROJECT_DIR form: ${command}`);
  return match[1];
}

for (const [event, matcher, script] of [
  ["PreToolUse", "Edit|Write|MultiEdit|NotebookEdit", "protect-files.mjs"],
  ["PostToolUse", "Edit|Write|MultiEdit", "lint-edited-file.mjs"],
  ["Stop", undefined, "test-gate.mjs"],
]) {
  test(`${event} runs ${script}`, () => {
    const [group] = handlers(event);
    assert.equal(group.matcher, matcher);
    const [hook] = group.hooks;
    assert.equal(hook.type, "command");
    assert.equal(scriptOf(hook.command), script);
    assert.ok(existsSync(path.join(HOOKS_DIR, script)), `${script} exists`);
    assert.ok(Number.isInteger(hook.timeout) && hook.timeout > 0, "timeout in seconds");
  });
}
