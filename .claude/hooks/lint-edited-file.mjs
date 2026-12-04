#!/usr/bin/env node
// PostToolUse code-quality check (#22). After Claude edits a file it runs, on that file only:
//   - ESLint (.ts/.tsx/.js/.jsx/.mjs/.cjs), with the project's own config;
//   - Prettier --check (same files plus .css/.json), only if the project has a Prettier config.
// It never writes files (no --fix / --write) and never installs anything: a missing tool is
// skipped. Problems exit 2 so Claude sees them and fixes the file. It also records code edits
// for the Stop hook (test-gate.mjs).
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import {
  readHookInput,
  absolutePath,
  realPath,
  projectDir,
  isInside,
  findPackageRoot,
  isCodeFile,
  loadState,
  saveState,
  tail,
} from "./lib.mjs";

const ESLINT_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const PRETTIER_EXTENSIONS = new Set([...ESLINT_EXTENSIONS, ".css", ".json"]);
const PRETTIER_CONFIGS = [
  ".prettierrc",
  ".prettierrc.json",
  ".prettierrc.json5",
  ".prettierrc.yaml",
  ".prettierrc.yml",
  ".prettierrc.toml",
  ".prettierrc.js",
  ".prettierrc.mjs",
  ".prettierrc.cjs",
  "prettier.config.js",
  "prettier.config.mjs",
  "prettier.config.cjs",
  "prettier.config.ts",
];

function hasPrettierConfig(root) {
  if (PRETTIER_CONFIGS.some((name) => existsSync(path.join(root, name)))) return true;
  try {
    return "prettier" in JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  } catch {
    return false;
  }
}

// Resolves the package's own JS entry point (e.g. node_modules/eslint/bin/eslint.js) and runs
// it with this Node binary: no .cmd shims and no shell on any platform (security review #3).
function localBin(root, name) {
  const pkgDir = path.join(root, "node_modules", name);
  try {
    const { bin } = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8"));
    const entry = typeof bin === "string" ? bin : bin?.[name];
    if (typeof entry !== "string") return null;
    const file = path.resolve(pkgDir, entry);
    return isInside(pkgDir, file) && existsSync(file) ? file : null;
  } catch {
    return null;
  }
}

function run(bin, args, root) {
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: root,
    encoding: "utf8",
    timeout: 50_000,
    env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
  });
  return { ok: result.status === 0, output: `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ? String(result.error) : ""}` };
}

const input = readHookInput();
if (!input) {
  process.stderr.write("lint-edited-file hook: could not read the hook input as JSON; skipped.\n");
  process.exit(1);
}

const rawPath = input.tool_input?.file_path;
if (typeof rawPath !== "string" || rawPath === "") process.exit(0);

const file = realPath(absolutePath(rawPath, input));
if (!isCodeFile(file)) process.exit(0);
// Files outside the checkout (scratch folders in /tmp, other repos) are never linted, recorded
// or tested: their node_modules could hold anyone's code (security review #2).
if (!isInside(projectDir(input), file)) process.exit(0);
const root = findPackageRoot(file);
if (!root) process.exit(0);

const state = loadState(input.session_id);
if (!state.roots.includes(root)) state.roots.push(root);
saveState(input.session_id, state);

const ext = path.extname(file).toLowerCase();
const rel = path.relative(root, file).split(path.sep).join("/");
const problems = [];

const eslint = ESLINT_EXTENSIONS.has(ext) ? localBin(root, "eslint") : null;
if (eslint) {
  const result = run(eslint, ["--no-warn-ignored", "--", file], root);
  if (!result.ok) problems.push(`ESLint found problems in ${rel}:\n${tail(result.output)}`);
}

const prettier = PRETTIER_EXTENSIONS.has(ext) && hasPrettierConfig(root) ? localBin(root, "prettier") : null;
if (prettier) {
  const result = run(prettier, ["--check", file], root);
  if (!result.ok) {
    problems.push(
      `Prettier: ${rel} is not formatted. Run \`npx prettier --write ${rel}\` (this file only) and re-check.\n${tail(result.output, 20)}`,
    );
  }
}

if (problems.length > 0) {
  process.stderr.write(`BuddyUp PostToolUse hook (#22): fix these before moving on.\n\n${problems.join("\n\n")}\n`);
  process.exit(2);
}
process.exit(0);
