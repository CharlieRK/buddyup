// Shared helpers for BuddyUp's Claude Code hooks (#22). No dependencies: hooks must work
// before `npm ci` and must never install anything.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export function readHookInput() {
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    return input !== null && typeof input === "object" ? input : null;
  } catch {
    return null;
  }
}

// Claude Code sends absolute paths, but resolve relative ones against the session cwd anyway.
export function absolutePath(filePath, input) {
  const base = typeof input.cwd === "string" ? input.cwd : process.env.CLAUDE_PROJECT_DIR || process.cwd();
  return path.resolve(base, filePath);
}

// Follows symlinks on the deepest part of the path that exists, so a link to .env or a
// "dir/../" detour lands on the real target. Never reads file contents.
export function realPath(absPath) {
  const missing = [];
  let current = absPath;
  while (!existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) return absPath;
    missing.unshift(path.basename(current));
    current = parent;
  }
  try {
    return path.join(realpathSync(current), ...missing);
  } catch {
    return absPath;
  }
}

export function findPackageRoot(filePath) {
  let dir = path.dirname(filePath);
  for (;;) {
    if (existsSync(path.join(dir, "package.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".css", ".prisma"]);

export function isCodeFile(filePath) {
  const parts = filePath.split(path.sep);
  if (parts.includes("node_modules") || parts.includes(".next")) return false;
  // Prisma writes its client to src/generated (AGENTS.md: don't edit generated files).
  if (filePath.includes(`${path.sep}src${path.sep}generated${path.sep}`)) return false;
  return CODE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

// Per-session state shared by the PostToolUse and Stop hooks. Lives in the OS temp folder,
// not the repo, so it never shows up in git status.
function stateFile(sessionId) {
  const dir = process.env.BUDDYUP_HOOK_STATE_DIR || path.join(tmpdir(), "buddyup-claude-hooks");
  const safeId = String(sessionId || "unknown").replace(/[^A-Za-z0-9_-]/g, "_");
  return { dir, file: path.join(dir, `${safeId}.json`) };
}

export function loadState(sessionId) {
  const { file } = stateFile(sessionId);
  try {
    const state = JSON.parse(readFileSync(file, "utf8"));
    return { roots: Array.isArray(state.roots) ? state.roots : [], blocks: Number(state.blocks) || 0 };
  } catch {
    return { roots: [], blocks: 0 };
  }
}

export function saveState(sessionId, state) {
  const { dir, file } = stateFile(sessionId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(state));
}

export function clearState(sessionId) {
  rmSync(stateFile(sessionId).file, { force: true });
}

// Keeps the end of long tool output, where test runners print the summary, without the
// terminal colour codes (Vitest and Prettier ignore FORCE_COLOR=0).
const ANSI_ESCAPE = /\u001b\[[0-9;]*m/g;

export function tail(text, maxLines = 60) {
  const lines = String(text).replace(ANSI_ESCAPE, "").trimEnd().split("\n");
  return lines.length <= maxLines ? lines.join("\n") : ["…", ...lines.slice(-maxLines)].join("\n");
}
