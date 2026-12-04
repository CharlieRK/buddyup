#!/usr/bin/env node
// PreToolUse safety guard (#22). Blocks Claude's file tools (Edit, Write, MultiEdit,
// NotebookEdit) from touching:
//   1. real env files: any name starting with ".env" except ".env.example";
//   2. Prisma migrations that already exist: migration_lock.toml, any existing file under
//      prisma/migrations/, any new file inside a folder that already has a migration.sql, and
//      any path git already tracks (so "delete, then re-create" doesn't slip through).
// "Applied" is decided locally and conservatively (exists on disk or tracked by git); the
// database is never contacted. Exit 2 blocks the call and sends stderr to Claude.
// Boundary: this only sees Claude's file tools. Bash commands, other programs and humans are
// not covered; see docs/claude-hooks.md.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { readHookInput, absolutePath, realPath } from "./lib.mjs";

const FILE_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
const PREFIX = "Blocked by the BuddyUp PreToolUse hook (#22):";

function block(reason) {
  process.stderr.write(`${PREFIX} ${reason}\n`);
  process.exit(2);
}

function envFileReason(filePath) {
  const name = path.basename(filePath).toLowerCase();
  if (!name.startsWith(".env") || name === ".env.example") return null;
  return (
    `${path.basename(filePath)} is a real environment file and may hold secrets (AGENTS.md section 7). ` +
    "Claude must not create or edit .env files. Document new variables in .env.example and ask a human to update their own .env."
  );
}

// --literal-pathspecs: a "*" or "?" in a new folder name is a file name, not a glob (review #6).
function isTrackedByGit(cwd, paths) {
  const result = spawnSync("git", ["--literal-pathspecs", "-C", cwd, "ls-files", "--", ...paths], {
    encoding: "utf8",
    timeout: 5_000,
  });
  return result.status === 0 && result.stdout.trim() !== "";
}

function nearestExistingDir(dir) {
  let current = dir;
  while (!existsSync(current) && path.dirname(current) !== current) current = path.dirname(current);
  return current;
}

function migrationReason(filePath) {
  const marker = `${path.sep}prisma${path.sep}migrations${path.sep}`;
  const index = filePath.toLowerCase().lastIndexOf(marker);
  if (index === -1) return null;

  const migrationsDir = filePath.slice(0, index + marker.length - 1);
  const parts = filePath.slice(index + marker.length).split(path.sep);
  const fix = "Applied migrations must never change; create a new migration (npm run db:migrate -- --name <change>) instead.";

  if (parts.length === 1 && parts[0].toLowerCase() === "migration_lock.toml") {
    return `prisma/migrations/migration_lock.toml is managed by Prisma. ${fix}`;
  }
  if (existsSync(filePath)) {
    return `${parts.join("/")} is an existing migration file and is treated as applied. ${fix}`;
  }
  const appliedSql = parts.length > 1 ? path.join(migrationsDir, parts[0], "migration.sql") : null;
  if (appliedSql && existsSync(appliedSql)) {
    return `the folder prisma/migrations/${parts[0]} already holds a migration and is treated as applied. ${fix}`;
  }
  const tracked = appliedSql ? [filePath, appliedSql] : [filePath];
  if (isTrackedByGit(nearestExistingDir(migrationsDir), tracked)) {
    return `${parts.join("/")} is a committed migration (tracked by git) and is treated as applied. ${fix}`;
  }
  return null;
}

function main() {
  const input = readHookInput();
  if (!input) block("could not read the hook input as JSON, so the edit was stopped to be safe.");
  if (!FILE_TOOLS.has(input.tool_name)) process.exit(0);

  // Check every path field the tool might write to, not just the first one (review #7).
  const toolInput = input.tool_input ?? {};
  const rawPaths = ["file_path", "notebook_path"]
    .map((key) => toolInput[key])
    .filter((value) => typeof value === "string" && value.trim() !== "");
  if (rawPaths.length === 0) block(`${input.tool_name} was called without a file path, so it could not be checked.`);

  // Check both the normalized path and its symlink-resolved target.
  for (const rawPath of rawPaths) {
    const resolved = absolutePath(rawPath, input);
    for (const candidate of new Set([resolved, realPath(resolved)])) {
      const reason = envFileReason(candidate) ?? migrationReason(candidate);
      if (reason) block(reason);
    }
  }
  process.exit(0);
}

// An unexpected error must not let the edit through (exit 1 would be non-blocking; review #5).
try {
  main();
} catch (error) {
  block(`the guard hit an unexpected error (${error instanceof Error ? error.name : "unknown"}), so the edit was stopped to be safe.`);
}
