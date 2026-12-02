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
//
// Settings: the checkout's Prettier settings (.prettierrc*, .prettierignore, .gitignore, package.json
// "prettier", .editorconfig) belong to the change under review, so a PR could weaken them and pass.
// When the merge base has Prettier settings, every changed file must therefore also pass under the
// merge base's settings, read from git, not from the checkout. A PR that only changes settings still
// passes; reformat code in a separate PR once the new settings are on the base branch.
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
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as prettier from "prettier";

const USAGE = "Usage: node scripts/format-check-changed.mjs --base <commit-ish> [--write]";
const IGNORE_FILES = [".gitignore", ".prettierignore"];
// Every file that can change how Prettier treats another file (searched in any directory).
const SETTINGS_FILE =
  /(^|\/)(package\.json|package\.yaml|\.prettierrc(\.[^/]+)?|prettier\.config\.[^/]+|\.editorconfig|\.prettierignore|\.gitignore)$/;
// The subset that means "this commit has Prettier settings" (package.json counts only with a "prettier" key).
const PRETTIER_SETTINGS = /(^|\/)(package\.yaml|\.prettierrc(\.[^/]+)?|prettier\.config\.[^/]+|\.prettierignore)$/;
const HEAD_LABEL = "this change's settings";
const BASE_LABEL = "the merge base settings";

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

// Splits NUL-separated git output. A name that is not valid UTF-8 cannot be passed back to the file
// system or to Prettier unchanged, so it is an error rather than a silently skipped file.
export function parseGitPaths(bytes) {
  const names = [];
  let start = 0;
  while (start < bytes.length) {
    let end = bytes.indexOf(0, start);
    if (end === -1) end = bytes.length;
    const raw = bytes.subarray(start, end);
    start = end + 1;
    if (raw.length === 0) continue;
    const name = raw.toString("utf8");
    if (!Buffer.from(name, "utf8").equals(raw)) {
      throw new Error(`A changed filename is not valid UTF-8 (${JSON.stringify(name)}), so it cannot be checked.`);
    }
    names.push(name);
  }
  return names;
}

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

// Writes the merge base's settings files into a temporary directory, from git objects.
function baseSettings(mergeBase) {
  const dir = mkdtempSync(join(tmpdir(), "prettier-base-settings-"));
  let present = false;
  const entries = gitBytes(["ls-tree", "-r", "-z", "--full-tree", mergeBase]);
  for (const entry of parseGitPaths(entries)) {
    const tab = entry.indexOf("\t");
    const [, type, sha] = entry.slice(0, tab).split(" ");
    const path = entry.slice(tab + 1);
    if (type !== "blob" || !SETTINGS_FILE.test(path)) continue;
    const content = gitBytes(["cat-file", "blob", sha]);
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
    if (PRETTIER_SETTINGS.test(path)) present = true;
    else if (basename(path) === "package.json" && hasPrettierKey(content)) present = true;
  }
  return { dir, present };
}

function hasPrettierKey(content) {
  try {
    const json = JSON.parse(content.toString("utf8"));
    return json !== null && typeof json === "object" && "prettier" in json;
  } catch {
    return true; // Unreadable package.json: assume it may configure Prettier and check with it.
  }
}

// Returns the Prettier parser for `path` under one set of settings, or null if ignored/unsupported.
async function parserFor(path, ignorePath) {
  const info = await prettier.getFileInfo(path, { ignorePath, resolveConfig: true });
  if (info.ignored) return { ignored: true, parser: null };
  return { ignored: false, parser: info.inferredParser };
}

async function optionsFor(configPath, file) {
  const config = (await prettier.resolveConfig(configPath, { editorconfig: true })) ?? {};
  return { ...config, filepath: file };
}

// Returns "formatted", "unformatted" or { error }.
async function check(source, options) {
  try {
    return (await prettier.check(source, options)) ? "formatted" : "unformatted";
  } catch (error) {
    return { error: String(error instanceof Error ? error.message : error).split("\n")[0] };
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
  const settings = baseSettings(mergeBase);
  try {
    return await run(opts, { baseSha, mergeBase, files }, settings);
  } finally {
    rmSync(settings.dir, { recursive: true, force: true });
  }
}

async function run(opts, { baseSha, mergeBase, files }, settings) {
  const baseIgnore = IGNORE_FILES.map((f) => join(settings.dir, f));
  const ignored = [];
  const unsupported = [];
  const skipped = [];
  const newlyIgnored = [];
  const written = [];
  const unformatted = []; // { file, labels }
  const parseErrors = []; // { file, message }
  let checked = 0;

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
    if (stat.isSymbolicLink()) {
      skipped.push({ file, reason: "symlink" });
      continue;
    }
    if (!stat.isFile()) {
      skipped.push({ file, reason: "not a regular file" });
      continue;
    }

    const runs = [];
    const head = await parserFor(file, IGNORE_FILES);
    if (head.parser) runs.push({ label: HEAD_LABEL, configPath: file });
    if (settings.present) {
      const basePath = join(settings.dir, file);
      mkdirSync(dirname(basePath), { recursive: true });
      const base = await parserFor(basePath, baseIgnore);
      if (base.parser) runs.push({ label: BASE_LABEL, configPath: basePath });
      if (base.parser && !head.parser) newlyIgnored.push(file);
    }
    if (runs.length === 0) {
      (head.ignored ? ignored : unsupported).push(file);
      continue;
    }
    checked++;

    let source = readFileSync(file, "utf8");
    if (opts.write) {
      // Format with the first applicable settings (the change's own when it checks the file).
      try {
        const formatted = await prettier.format(source, await optionsFor(runs[0].configPath, file));
        if (formatted !== source) {
          writeFileSync(file, formatted);
          written.push(file);
          source = formatted;
        }
      } catch {
        // Reported as a parse error by the check below.
      }
    }
    const failedUnder = [];
    for (const { label, configPath } of runs) {
      const result = await check(source, await optionsFor(configPath, file));
      if (result === "unformatted") failedUnder.push(label);
      else if (typeof result === "object") {
        parseErrors.push({ file, message: result.error });
        break;
      }
    }
    if (failedUnder.length > 0) unformatted.push({ file, labels: failedUnder });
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
  else if (checked === 0) lines.push("No changed file is in Prettier's scope. Nothing was checked.");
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
  if (failed === 0 && checked > 0) lines.push("All checked files use Prettier code style.");
  console.log(lines.join("\n"));

  if (process.env.GITHUB_ACTIONS === "true") {
    for (const { file, labels } of unformatted) {
      const message = `File is not formatted (under ${labels.join(" and ")}).`;
      console.log(`::error file=${escapeProperty(file)},title=Prettier::${escapeData(message)}`);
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
      settings.present
        ? "Checked with this change's and the merge base's settings."
        : "Checked with this change's settings only (the merge base has none).",
      "",
      `- Changed files: ${files.length}`,
      `- Checked: ${checked}`,
      `- Ignored: ${ignored.length}, no parser: ${unsupported.length}, skipped: ${skipped.length}, newly ignored by this change: ${newlyIgnored.length}`,
      `- Need formatting: ${unformatted.length}`,
      `- Could not be parsed: ${parseErrors.length}`,
      ...[...unformatted.map((u) => u.file), ...parseErrors.map((p) => p.file)].map((f) => `  - ${mdName(f)}`),
      "",
    ];
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join("\n"));
  }
  return failed > 0 ? 1 : 0;
}

// Run only as a script, so tests can import parseGitPaths.
const invokedPath = process.argv[1] ? realpathSync(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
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
}
