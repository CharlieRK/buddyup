#!/usr/bin/env node
// Prettier check for the files a branch changes, compared with the merge base of --base and HEAD.
//
// Temporary CI scope while branches are still being developed in parallel (#2): checking the whole
// repository now would fail on files nobody on this branch touched, and reformatting all of them
// would conflict with open branches. Plan for switching to `prettier --check .`: docs/formatting.md.
//
//   node scripts/format-check-changed.mjs --base <commit-ish> [--write]
//
// Exit codes: 0 every changed file in scope is formatted (or nothing is in scope; the output says
// so), 1 at least one file needs formatting or cannot be parsed, 2 usage or git error. Errors exit 2,
// never 0, so a broken base or a shallow clone cannot turn into a green check.
//
// Files are classified through Prettier's API rather than passed to the CLI, so a filename is never
// read as a glob or an option, and every changed file is reported as checked, ignored, unsupported
// or skipped.
import { spawnSync } from "node:child_process";
import { appendFileSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import * as prettier from "prettier";

const USAGE = "Usage: node scripts/format-check-changed.mjs --base <commit-ish> [--write]";
const IGNORE_FILES = [".gitignore", ".prettierignore"];

class UsageError extends Error {}

function parseArgs(argv) {
  const opts = { base: undefined, write: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--write") opts.write = true;
    else if (arg === "--base") {
      if (i + 1 >= argv.length) throw new UsageError("--base needs a value.");
      opts.base = argv[++i];
    } else if (arg.startsWith("--base=")) opts.base = arg.slice("--base=".length);
    else throw new UsageError(`Unknown argument ${JSON.stringify(arg)}.`);
  }
  if (!opts.base) throw new UsageError("--base is required and must not be empty.");
  // A value starting with "-" would be read by git as an option.
  if (opts.base.startsWith("-")) throw new UsageError(`Invalid --base ${JSON.stringify(opts.base)}.`);
  return opts;
}

// Runs git with an argument array (no shell). Returns stdout, or throws with git's message.
function git(args, { cwd } = {}) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`git could not be started: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr.trim() || `exit ${r.status}`}`);
  return r.stdout;
}

function changedFiles(base) {
  const root = git(["rev-parse", "--show-toplevel"]).trim();
  process.chdir(root);
  let baseSha;
  try {
    baseSha = git(["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`]).trim();
  } catch {
    throw new Error(
      `Base ${JSON.stringify(base)} is not a commit in this clone (missing history? CI needs fetch-depth: 0).`,
    );
  }
  const mergeBase = git(["merge-base", baseSha, "HEAD"]).trim();
  // Merge base against the working tree: in CI that equals HEAD; locally it also covers uncommitted
  // edits to tracked files. -z keeps every byte of a filename (spaces, quotes, newlines). Deleted
  // files are left out; a rename is listed under its new name.
  const out = git(["diff", "--name-only", "-z", "--no-ext-diff", "--diff-filter=ACMRT", mergeBase, "--"]);
  return { baseSha, mergeBase, files: out.split("\0").filter(Boolean) };
}

async function classify(file) {
  let stat;
  try {
    stat = lstatSync(file);
  } catch {
    return { file, kind: "skipped", reason: "missing from the working tree" };
  }
  // Like the Prettier CLI, never follow a symlink: its target may be outside the repository.
  if (stat.isSymbolicLink()) return { file, kind: "skipped", reason: "symlink" };
  if (!stat.isFile()) return { file, kind: "skipped", reason: "not a regular file" };
  const info = await prettier.getFileInfo(file, { ignorePath: IGNORE_FILES });
  if (info.ignored) return { file, kind: "ignored" };
  if (!info.inferredParser) return { file, kind: "unsupported" };
  return { file, kind: "checkable" };
}

async function checkFile(file, write) {
  const source = readFileSync(file, "utf8");
  const config = (await prettier.resolveConfig(file, { editorconfig: true })) ?? {};
  const options = { ...config, filepath: file };
  try {
    if (!write) return (await prettier.check(source, options)) ? "formatted" : "unformatted";
    const formatted = await prettier.format(source, options);
    if (formatted === source) return "formatted";
    writeFileSync(file, formatted);
    return "written";
  } catch (error) {
    const firstLine = String(error instanceof Error ? error.message : error).split("\n")[0];
    return { error: firstLine };
  }
}

// GitHub workflow command escaping, so a filename cannot end or inject an annotation.
const escapeData = (s) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escapeProperty = (s) => escapeData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
// Printed names are JSON strings: a newline in a filename cannot start a new log line.
const show = (file) => JSON.stringify(file);
const mdName = (file) => `\`${show(file).replace(/`/g, "\\u0060")}\``;

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { baseSha, mergeBase, files } = changedFiles(opts.base);

  const classified = [];
  for (const file of files) classified.push(await classify(file));
  const checkable = classified.filter((c) => c.kind === "checkable");

  const unformatted = [];
  const written = [];
  const parseErrors = [];
  for (const { file } of checkable) {
    const result = await checkFile(file, opts.write);
    if (result === "unformatted") unformatted.push(file);
    else if (result === "written") written.push(file);
    else if (typeof result === "object") parseErrors.push({ file, message: result.error });
  }

  const ignored = classified.filter((c) => c.kind === "ignored").map((c) => c.file);
  const unsupported = classified.filter((c) => c.kind === "unsupported").map((c) => c.file);
  const skipped = classified.filter((c) => c.kind === "skipped");

  const lines = [];
  lines.push(`Prettier ${prettier.version}: changed files only, merge base ${mergeBase.slice(0, 12)}`);
  lines.push(`  (base ${baseSha.slice(0, 12)} ... HEAD). The repository-wide check was NOT run.`);
  lines.push(`Checked ${checkable.length} of ${files.length} changed file(s).`);
  if (files.length === 0) lines.push("No files changed between the merge base and HEAD.");
  else if (checkable.length === 0) lines.push("No changed file is in Prettier's scope. Nothing was checked.");
  const section = (title, items) => {
    if (items.length === 0) return;
    lines.push(`${title}:`);
    for (const item of items) lines.push(`  ${item}`);
  };
  section(
    "Not checked, ignored by .prettierignore or .gitignore",
    ignored.map((f) => show(f)),
  );
  section(
    "Not checked, no Prettier parser for this file type",
    unsupported.map((f) => show(f)),
  );
  section(
    "Not checked, skipped",
    skipped.map((s) => `${show(s.file)} (${s.reason})`),
  );
  section(
    "Formatted by --write",
    written.map((f) => show(f)),
  );
  section(
    "Could not be parsed",
    parseErrors.map((p) => `${show(p.file)}: ${p.message}`),
  );
  section(
    "Need formatting",
    unformatted.map((f) => show(f)),
  );

  const failed = unformatted.length + parseErrors.length;
  if (unformatted.length > 0) {
    lines.push(`${unformatted.length} file(s) need formatting. Fix: npm run format:changed -- --base ${opts.base}`);
  }
  if (parseErrors.length > 0) lines.push(`${parseErrors.length} file(s) could not be parsed by Prettier.`);
  if (failed === 0 && checkable.length > 0) lines.push("All checked files use Prettier code style.");
  console.log(lines.join("\n"));

  if (process.env.GITHUB_ACTIONS === "true") {
    for (const file of unformatted) {
      console.log(`::error file=${escapeProperty(file)},title=Prettier::${escapeData("File is not formatted.")}`);
    }
    for (const { file, message } of parseErrors) {
      console.log(`::error file=${escapeProperty(file)},title=Prettier::${escapeData(message)}`);
    }
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const md = [
      `### Prettier: changed files only`,
      "",
      `The repository-wide check was NOT run (see docs/formatting.md). Merge base \`${mergeBase.slice(0, 12)}\`.`,
      "",
      `- Changed files: ${files.length}`,
      `- Checked: ${checkable.length}`,
      `- Ignored: ${ignored.length}, no parser: ${unsupported.length}, skipped: ${skipped.length}`,
      `- Need formatting: ${unformatted.length}`,
      `- Could not be parsed: ${parseErrors.length}`,
      ...[...unformatted, ...parseErrors.map((p) => p.file)].map((f) => `  - ${mdName(f)}`),
      "",
    ];
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join("\n"));
  }
  return failed > 0 ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`format-check-changed: ${message}`);
    if (error instanceof UsageError) console.error(USAGE);
    if (process.env.GITHUB_ACTIONS === "true") console.log(`::error title=Prettier::${escapeData(message)}`);
    process.exit(2);
  },
);
