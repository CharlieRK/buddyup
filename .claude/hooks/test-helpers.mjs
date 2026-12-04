// Shared helpers for the hook tests. Every test builds a throwaway project in the OS temp
// folder, so the real .env, migrations and node_modules are never touched.
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HOOKS_DIR = path.dirname(fileURLToPath(import.meta.url));

export function makeProject() {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "buddyup-hook-test-")));
  const stateDir = path.join(root, ".hook-state");
  mkdirSync(stateDir);
  return { root, stateDir };
}

export function writeFile(root, relPath, content = "", mode) {
  const file = path.join(root, relPath);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
  if (mode) chmodSync(file, mode);
  return file;
}

// Runs a hook script the way Claude Code does: JSON on stdin, project dir in the environment.
export function runHook(script, input, { root, stateDir, env = {} } = {}) {
  const stdin = typeof input === "string" ? input : JSON.stringify(input);
  const result = spawnSync(process.execPath, [path.join(HOOKS_DIR, script)], {
    input: stdin,
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      CLAUDE_PROJECT_DIR: root,
      BUDDYUP_HOOK_STATE_DIR: stateDir,
      ...env,
    },
    timeout: 60_000,
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

export function git(root, ...args) {
  const result = spawnSync("git", ["-C", root, ...args], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout;
}

export function initGitRepo(root) {
  git(root, "init", "-q");
  git(root, "config", "user.email", "hook-test@example.invalid");
  git(root, "config", "user.name", "Hook Test");
  git(root, "config", "commit.gpgsign", "false");
  git(root, "config", "core.hooksPath", "/dev/null");
}

export function toolEvent(event, toolName, toolInput, extra = {}) {
  return {
    session_id: "test-session",
    transcript_path: "/dev/null",
    permission_mode: "default",
    hook_event_name: event,
    tool_name: toolName,
    tool_input: toolInput,
    ...extra,
  };
}
