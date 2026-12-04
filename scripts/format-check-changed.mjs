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
// so), 1 at least one file needs formatting or cannot be parsed, 2 usage, git or settings error.
// Errors exit 2, never 0, so a broken base or a shallow clone cannot turn into a green check.
//
// Files are classified through Prettier's API rather than passed to the CLI, so a filename is never
// read as a glob or an option, and every changed file is reported as checked, ignored, unsupported
// or skipped.
//
// Two passes, because the checkout's Prettier settings belong to the change under review:
// 1. Merge-base settings (trusted): read from git objects into a temporary directory and checked in
//    this process. Runs first, and this process alone decides the exit code.
// 2. This change's settings: a PR can weaken them, and loading a JS config or a plugin runs PR code
//    (it could call process.exit(0)). So this pass runs in a child process (--head-worker) whose
//    report can only add failures. If the child dies or its report is unusable, the check exits 2.
// A file must pass both. A PR that only changes settings still passes; reformat code in a separate
// PR once the new settings are on the base branch. When the merge base has no Prettier settings
// (the PR that introduces Prettier), only pass 2 runs, and the output says so.
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import * as prettier from "prettier";
import { insideDir, parseGitPaths, settingsEntries } from "./lib/git-paths.mjs";

const USAGE = "Usage: node scripts/format-check-changed.mjs --base <commit-ish> [--write]";
const IGNORE_FILES = [".gitignore", ".prettierignore"];
// Every file that can change how Prettier treats another file (searched in any directory).
const SETTINGS_FILE =
  /(^|\/)(package\.json|package\.yaml|\.prettierrc(\.[^/]+)?|prettier\.config\.[^/]+|\.editorconfig|\.prettierignore|\.gitignore)$/;
// The subset that means "this commit has Prettier settings" (package.json counts only with a "prettier" key).
const PRETTIER_SETTINGS = /(^|\/)(package\.yaml|\.prettierrc(\.[^/]+)?|prettier\.config\.[^/]+|\.prettierignore)$/;
const HEAD_LABEL = "this change's settings";
const BASE_LABEL = "the merge base settings";
const WORKER_FLAG = "--head-worker";
const WORKER_MARKER = "FORMAT-CHECK-HEAD-RESULT ";
const SELF = fileURLToPath(import.meta.url);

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

// Runs git with an argument array (no shell). Returns stdout as a Buffer, or throws with git's message.
function gitBytes(args) {
  const r = spawnSync("git", args, { maxBuffer: 256 * 1024 * 1024 });
  if (r.error) throw new Error(`git could not be started: ${r.error.message}`);
  if (r.status !== 0) {
    throw new Error(`git ${args[0]} failed: ${r.stderr.toString("utf8").trim() || `exit ${r.status}`}`);
  }
  return r.stdout;
}
const gitText = (args) => gitBytes(args).toString("utf8").trim();

function changedFiles(base) {
  process.chdir(gitText(["rev-parse", "--show-toplevel"]));
  let baseSha;
  try {
    baseSha = gitText(["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`]);
  } catch {
    throw new Error(
      `Base ${JSON.stringify(base)} is not a commit in this clone (missing history? CI needs fetch-depth: 0).`,
    );
  }
  const mergeBase = gitText(["merge-base", baseSha, "HEAD"]);
  // Merge base against the working tree: in CI that equals HEAD; locally it also covers uncommitted
  // edits to tracked files. -z keeps every byte of a filename (spaces, quotes, newlines). Deleted
  // files are left out; a rename is listed under its new name.
  const out = gitBytes(["diff", "--name-only", "-z", "--no-ext-diff", "--diff-filter=ACMRT", mergeBase, "--"]);
  return { baseSha, mergeBase, files: parseGitPaths(out) };
}

// Writes the merge base's settings files into `dir`, from git objects. Returns whether any of them
// configures Prettier.
function materializeBaseSettings(mergeBase, dir) {
  let present = false;
  const tree = gitBytes(["ls-tree", "-r", "-z", "--full-tree", mergeBase]);
  for (const { path, sha } of settingsEntries(tree, SETTINGS_FILE)) {
    const content = gitBytes(["cat-file", "blob", sha]);
    const target = insideDir(dir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
    if (PRETTIER_SETTINGS.test(path)) present = true;
    else if (basename(path) === "package.json" && hasPrettierKey(content)) present = true;
  }
  return present;
}

function hasPrettierKey(content) {
  try {
    const json = JSON.parse(content.toString("utf8"));
    return json !== null && typeof json === "object" && "prettier" in json;
  } catch {
    return true; // Unreadable package.json: assume it may configure Prettier and check with it.
  }
}

// Returns { ignored, parser } for `path` under one set of settings.
async function parserFor(path, ignorePath) {
  const info = await prettier.getFileInfo(path, { ignorePath, resolveConfig: true });
  return { ignored: info.ignored, parser: info.ignored ? null : info.inferredParser };
}

// For the merge-base pass: the config Prettier would use must come from the temporary directory,
// never from a directory above it (where anything could have been placed, e.g. by install scripts).
async function assertBaseConfigInside(dir, basePath) {
  const found = await prettier.resolveConfigFile(basePath);
  if (!found) return;
  const rel = relative(realpathSync(dir), realpathSync(found));
  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`Prettier found a config file outside the merge base settings: ${JSON.stringify(found)}.`);
  }
}

async function optionsFor(configPath, file) {
  const config = (await prettier.resolveConfig(configPath, { editorconfig: true })) ?? {};
  return { ...config, filepath: file };
}

const firstLine = (error) => String(error instanceof Error ? error.message : error).split("\n")[0];

// Returns "formatted", "unformatted", "written" or { error }.
async function checkOrWrite(file, source, options, write) {
  try {
    if (!write) return (await prettier.check(source, options)) ? "formatted" : "unformatted";
    const formatted = await prettier.format(source, options);
    if (formatted === source) return "formatted";
    writeFileSync(file, formatted);
    return "written";
  } catch (error) {
    return { error: firstLine(error) };
  }
}

// Child process: checks (or formats) the files from stdin with the checkout's settings and prints
// one marker line with the results. Runs PR-controlled settings code, so the parent only trusts its
// report to add failures.
async function headWorker() {
  const { files, write } = JSON.parse(readFileSync(0, "utf8"));
  const results = [];
  for (const file of files) {
    const head = await parserFor(file, IGNORE_FILES);
    if (!head.parser) {
      results.push({ file, kind: head.ignored ? "ignored" : "unsupported" });
      continue;
    }
    const source = readFileSync(file, "utf8");
    results.push({
      file,
      kind: "checkable",
      result: await checkOrWrite(file, source, await optionsFor(file, file), write),
    });
  }
  process.stdout.write(`\n${WORKER_MARKER}${JSON.stringify({ results })}\n`);
  return 0;
}

// Runs the head worker and returns { results: Map } or { error }.
function runHeadWorker(files, write) {
  // The child runs PR code: give it no GitHub Actions variables (step summary, env and output
  // files, tokens), so it cannot forge the summary or set variables for later steps.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(GITHUB_|ACTIONS_|RUNNER_|INPUT_)/.test(key)),
  );
  const r = spawnSync(process.execPath, [SELF, WORKER_FLAG], {
    env,
    input: JSON.stringify({ files, write }),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 10 * 60 * 1000,
  });
  if (r.error) return { error: `the check could not run (${r.error.message})` };
  if (r.status !== 0) return { error: `the check exited with ${r.status ?? r.signal}` };
  const reports = r.stdout.split("\n").filter((line) => line.startsWith(WORKER_MARKER));
  if (reports.length !== 1) return { error: `the check printed ${reports.length} reports instead of 1` };
  let parsed;
  try {
    parsed = JSON.parse(reports[0].slice(WORKER_MARKER.length));
  } catch {
    return { error: "the check printed an unreadable report" };
  }
  const results = new Map((Array.isArray(parsed?.results) ? parsed.results : []).map((x) => [x?.file, x]));
  if (results.size !== files.length || files.some((f) => !results.has(f))) {
    return { error: "the check's report does not cover every changed file" };
  }
  return { results };
}

// GitHub workflow command escaping, so a filename cannot end or inject an annotation.
const escapeData = (s) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escapeProperty = (s) => escapeData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
// Printed names are JSON strings: a newline in a filename cannot start a new log line.
const show = (file) => JSON.stringify(file);
const mdName = (file) => `\`${show(file).replace(/`/g, "\\u0060")}\``;

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const changed = changedFiles(opts.base);
  const { regular, skipped } = regularFiles(changed.files);
  // --write (local use, not a gate) formats with this change's settings first. It runs before the
  // temporary directory exists, so PR code cannot plant settings in it.
  const written = opts.write && regular.length > 0 ? runHeadWorker(regular, true) : null;
  const dir = mkdtempSync(join(tmpdir(), "prettier-base-settings-"));
  try {
    // A .git marker stops Prettier's .editorconfig search at the temporary directory.
    mkdirSync(join(dir, ".git"));
    const present = materializeBaseSettings(changed.mergeBase, dir);
    return await run(opts, changed, { dir, present }, { regular, skipped, written });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function regularFiles(files) {
  const skipped = [];
  const regular = [];
  for (const file of files) {
    let stat;
    try {
      stat = lstatSync(file);
    } catch {
      // Deletions are filtered out above, so a listed file that is missing means its name was not
      // read correctly. Never treat that as a pass.
      throw new Error(`Changed file ${show(file)} is not in the working tree, so it cannot be checked.`);
    }
    // Like the Prettier CLI, never follow a symlink: its target may be outside the repository.
    if (stat.isSymbolicLink()) skipped.push({ file, reason: "symlink" });
    else if (!stat.isFile()) skipped.push({ file, reason: "not a regular file" });
    else regular.push(file);
  }
  return { regular, skipped };
}

async function run(opts, { baseSha, mergeBase, files }, settings, { regular, skipped, written: writeRun }) {
  let head = writeRun;

  // Pass 1: merge-base settings, in this process, before any PR settings code runs.
  const baseResults = new Map();
  if (settings.present) {
    const baseIgnore = IGNORE_FILES.map((f) => join(settings.dir, f));
    for (const file of regular) {
      const basePath = insideDir(settings.dir, file);
      mkdirSync(dirname(basePath), { recursive: true });
      await assertBaseConfigInside(settings.dir, basePath);
      const base = await parserFor(basePath, baseIgnore);
      if (!base.parser) continue;
      const source = readFileSync(file, "utf8");
      baseResults.set(file, await checkOrWrite(file, source, await optionsFor(basePath, file), false));
    }
  }

  // Pass 2: this change's settings, in a child process.
  if (!opts.write && regular.length > 0) head = runHeadWorker(regular, false);
  const headResults = head?.results ?? new Map();

  const ignored = [];
  const unsupported = [];
  const newlyIgnored = [];
  const written = [];
  const unformatted = []; // { file, labels }
  const parseErrors = []; // { file, message }
  let checked = 0;
  for (const file of regular) {
    const h = headResults.get(file);
    const b = baseResults.get(file);
    const headChecks = h?.kind === "checkable";
    if (!headChecks && !b) {
      if (h) (h.kind === "ignored" ? ignored : unsupported).push(file);
      continue;
    }
    checked++;
    if (b && h && !headChecks) newlyIgnored.push(file);
    if (h?.result === "written") written.push(file);
    const labels = [];
    let parseError;
    for (const [label, result] of [
      [HEAD_LABEL, headChecks ? h.result : undefined],
      [BASE_LABEL, b],
    ]) {
      if (result === "unformatted") labels.push(label);
      else if (result && typeof result === "object" && !parseError) parseError = String(result.error ?? "parse error");
    }
    if (parseError) parseErrors.push({ file, message: parseError });
    else if (labels.length > 0) unformatted.push({ file, labels });
  }

  const lines = [];
  lines.push(`Prettier ${prettier.version}: changed files only, merge base ${mergeBase.slice(0, 12)}`);
  lines.push(`  (base ${baseSha.slice(0, 12)} ... HEAD). The repository-wide check was NOT run.`);
  lines.push(
    settings.present
      ? "Settings: this change's and the merge base's (a file must pass both)."
      : "Settings: this change's only (the merge base has no Prettier settings).",
  );
  lines.push(`Checked ${checked} of ${files.length} changed file(s).`);
  if (files.length === 0) lines.push("No files changed between the merge base and HEAD.");
  else if (checked === 0 && !head?.error) lines.push("No changed file is in Prettier's scope. Nothing was checked.");
  const section = (title, items) => {
    if (items.length === 0) return;
    lines.push(`${title}:`);
    for (const item of items) lines.push(`  ${item}`);
  };
  section("Not checked, ignored by .prettierignore or .gitignore", ignored.map(show));
  section("Not checked, no Prettier parser for this file type", unsupported.map(show));
  section(
    "Not checked, skipped",
    skipped.map((s) => `${show(s.file)} (${s.reason})`),
  );
  section("Ignored by this change's settings but checked with the merge base's", newlyIgnored.map(show));
  section("Formatted by --write", written.map(show));
  section(
    "Could not be parsed",
    parseErrors.map((p) => `${show(p.file)}: ${p.message}`),
  );
  section(
    "Need formatting",
    unformatted.map((u) => `${show(u.file)} (under ${u.labels.join(" and ")})`),
  );

  const failed = unformatted.length + parseErrors.length;
  if (unformatted.length > 0) {
    lines.push(`${unformatted.length} file(s) need formatting. Fix: npm run format:changed -- --base ${opts.base}`);
  }
  if (parseErrors.length > 0) lines.push(`${parseErrors.length} file(s) could not be parsed by Prettier.`);
  if (head?.error) {
    lines.push(`${regular.length} file(s) could not be checked with this change's settings: ${head.error}.`);
    lines.push("Loading this change's Prettier settings failed (a config or plugin that throws or exits?).");
  }
  if (failed === 0 && checked > 0 && !head?.error) lines.push("All checked files use Prettier code style.");
  console.log(lines.join("\n"));

  if (process.env.GITHUB_ACTIONS === "true") {
    for (const { file, labels } of unformatted) {
      const message = `File is not formatted (under ${labels.join(" and ")}).`;
      console.log(`::error file=${escapeProperty(file)},title=Prettier::${escapeData(message)}`);
    }
    for (const { file, message } of parseErrors) {
      console.log(`::error file=${escapeProperty(file)},title=Prettier::${escapeData(message)}`);
    }
    if (head?.error) console.log(`::error title=Prettier::${escapeData(`Settings check failed: ${head.error}`)}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const md = [
      `### Prettier: changed files only`,
      "",
      `The repository-wide check was NOT run (see docs/formatting.md). Merge base \`${mergeBase.slice(0, 12)}\`.`,
      settings.present
        ? "Checked with this change's and the merge base's settings."
        : "Checked with this change's settings only (the merge base has none).",
      "",
      `- Changed files: ${files.length}`,
      `- Checked: ${checked}`,
      `- Ignored: ${ignored.length}, no parser: ${unsupported.length}, skipped: ${skipped.length}, newly ignored by this change: ${newlyIgnored.length}`,
      `- Need formatting: ${unformatted.length}`,
      `- Could not be parsed: ${parseErrors.length}`,
      ...(head?.error ? [`- **Could not check with this change's settings:** ${escapeData(head.error)}`] : []),
      ...[...unformatted.map((u) => u.file), ...parseErrors.map((p) => p.file)].map((f) => `  - ${mdName(f)}`),
      "",
    ];
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join("\n"));
  }
  if (head?.error) return 2;
  return failed > 0 ? 1 : 0;
}

const entry = process.argv[2] === WORKER_FLAG ? headWorker : main;
entry().then(
  (code) => process.exit(code),
  (error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`format-check-changed: ${message}`);
    if (error instanceof UsageError) console.error(USAGE);
    if (process.env.GITHUB_ACTIONS === "true") console.log(`::error title=Prettier::${escapeData(message)}`);
    process.exit(2);
  },
);
