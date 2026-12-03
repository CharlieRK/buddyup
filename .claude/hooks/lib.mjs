// Shared helpers for BuddyUp's Claude Code hooks (#22). No dependencies: hooks must work
// before `npm ci` and must never install anything.
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  existsSync,
  realpathSync,
  lstatSync,
  readlinkSync,
  chmodSync,
} from "node:fs";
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
// "dir/../" detour lands on the real target. A dangling link is followed to where it would
// create the file. Never reads file contents.
export function realPath(absPath, depth = 0) {
  if (depth > 40) return absPath;
  const missing = [];
  let current = absPath;
  for (;;) {
    let stat = null;
    try {
      stat = lstatSync(current);
    } catch {
      // Doesn't exist yet: look at the parent.
    }
    if (stat?.isSymbolicLink()) {
      const target = path.resolve(path.dirname(current), readlinkSync(current));
      return realPath(path.join(target, ...missing), depth + 1);
    }
    if (stat) {
      try {
        return path.join(realpathSync(current), ...missing);
      } catch {
        return absPath;
      }
    }
    const parent = path.dirname(current);
    if (parent === current) return absPath;
    missing.unshift(path.basename(current));
    current = parent;
  }
}

// The checkout Claude Code was started in. Hooks only lint, record and test inside it.
export function projectDir(input) {
  const dir = process.env.CLAUDE_PROJECT_DIR || (typeof input.cwd === "string" ? input.cwd : process.cwd());
  return realPath(path.resolve(dir));
}

export function isInside(dir, filePath) {
  const rel = path.relative(dir, filePath);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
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
// not the repo, so it never shows up in git status. The folder must be a real directory owned
// by this user with mode 0700, otherwise state is ignored: on a shared /tmp another user could
// pre-create it and plant roots for the Stop hook to run `npm test` in (security review #1).
function stateFile(sessionId) {
  const dir = process.env.BUDDYUP_HOOK_STATE_DIR || path.join(tmpdir(), "buddyup-claude-hooks");
  const safeId = String(sessionId || "unknown").replace(/[^A-Za-z0-9_-]/g, "_");
  return { dir, file: path.join(dir, `${safeId}.json`) };
}

function privateStateDir(dir, create) {
  try {
    if (create) mkdirSync(dir, { recursive: true, mode: 0o700 });
    const stat = lstatSync(dir);
    if (!stat.isDirectory() || stat.isSymbolicLink()) return false;
    if (typeof process.getuid === "function" && stat.uid !== process.getuid()) return false;
    if ((stat.mode & 0o077) !== 0) chmodSync(dir, 0o700);
    return true;
  } catch {
    return false;
  }
}

export function loadState(sessionId) {
  const { dir, file } = stateFile(sessionId);
  if (!privateStateDir(dir, false)) return { roots: [], blocks: 0 };
  try {
    const state = JSON.parse(readFileSync(file, "utf8"));
    const roots = Array.isArray(state.roots) ? state.roots.filter((root) => typeof root === "string") : [];
    return { roots, blocks: Number(state.blocks) || 0 };
  } catch {
    return { roots: [], blocks: 0 };
  }
}

export function saveState(sessionId, state) {
  const { dir, file } = stateFile(sessionId);
  if (!privateStateDir(dir, true)) return;
  writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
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
