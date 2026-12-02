// Tests for scripts/format-check-changed.mjs, the temporary changed-files Prettier gate (#2).
// Each test builds a throwaway git repository that uses this repo's real .prettierrc.json and
// .prettierignore, then runs the script as CI does. Run with: npm run test:scripts
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = join(REPO, "scripts", "format-check-changed.mjs");

const GOOD = 'export const answer = { value: 42, label: "life" };\n';
const BAD = "export const answer={value:42,label:'life'}\n";
const BROKEN = "export const answer = {\n";

function git(cwd, ...args) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout.trim();
}

function write(root, file, content) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), content);
}

// A repository with one base commit on "main" and a "feature" branch checked out.
function makeRepo(t, baseFiles = {}) {
  const root = mkdtempSync(join(tmpdir(), "fmt-changed-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.email", "test@example.invalid");
  git(root, "config", "user.name", "Format Test");
  git(root, "config", "commit.gpgsign", "false");
  // Never run a hook from the developer's global config inside these throwaway repos.
  git(root, "config", "core.hooksPath", "/dev/null");
  cpSync(join(REPO, ".prettierrc.json"), join(root, ".prettierrc.json"));
  cpSync(join(REPO, ".prettierignore"), join(root, ".prettierignore"));
  for (const [file, content] of Object.entries({ "src/base.ts": GOOD, ...baseFiles })) write(root, file, content);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  const base = git(root, "rev-parse", "HEAD");
  git(root, "checkout", "-q", "-b", "feature");
  return { root, base };
}

function commit(root, files, { remove = [], rename = [] } = {}) {
  for (const [file, content] of Object.entries(files)) write(root, file, content);
  for (const file of remove) git(root, "rm", "-q", "--", file);
  for (const [from, to] of rename) {
    mkdirSync(dirname(join(root, to)), { recursive: true });
    git(root, "mv", "--", from, to);
  }
  git(root, "add", "-A");
  git(root, "commit", "-q", "--allow-empty", "-m", "change");
}

function run(cwd, args, env = {}) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GITHUB_STEP_SUMMARY: "", GITHUB_ACTIONS: "", ...env },
  });
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` };
}

test("fails on a changed file that violates the formatting rules", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, { "src/bad.ts": BAD });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /src\/bad\.ts/);
  assert.match(r.out, /1 file\(s\) need formatting/);
});

test("passes when every changed file is formatted, and says how many were checked", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, { "src/good.ts": GOOD, "src/styles.css": "a {\n  color: red;\n}\n" });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Checked 2 of 2 changed file\(s\)/);
  assert.match(r.out, /changed files only/i);
  assert.match(r.out, /repository-wide check was NOT run/i);
});

test("does not check misformatted files the branch did not change", (t) => {
  const { root, base } = makeRepo(t, { "src/legacy.ts": BAD });
  commit(root, { "src/good.ts": GOOD });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /legacy\.ts/);
});

test("checks the whole file when a branch touches a pre-existing misformatted file", (t) => {
  const { root, base } = makeRepo(t, { "src/legacy.ts": BAD });
  commit(root, { "src/legacy.ts": `${BAD}export const more = 1;\n` });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /src\/legacy\.ts/);
});

test("uses the merge base, so commits that landed on the base branch later are not checked", (t) => {
  const { root } = makeRepo(t);
  commit(root, { "src/good.ts": GOOD });
  git(root, "checkout", "-q", "main");
  commit(root, { "src/main-only.ts": BAD });
  const mainTip = git(root, "rev-parse", "HEAD");
  git(root, "checkout", "-q", "feature");
  const r = run(root, ["--base", mainTip]);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /main-only/);
  assert.match(r.out, /Checked 1 of 1/);
});

test("exits 2 when --base is missing or empty (fail closed, never a silent pass)", (t) => {
  const { root } = makeRepo(t);
  commit(root, { "src/bad.ts": BAD });
  assert.equal(run(root, []).code, 2);
  assert.equal(run(root, ["--base", ""]).code, 2);
  assert.equal(run(root, ["--base"]).code, 2);
});

test("exits 2 when the base cannot be resolved (for example a shallow clone or the all-zero SHA)", (t) => {
  const { root } = makeRepo(t);
  commit(root, { "src/bad.ts": BAD });
  const zero = run(root, ["--base", "0000000000000000000000000000000000000000"]);
  assert.equal(zero.code, 2, zero.out);
  const missing = run(root, ["--base", "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef"]);
  assert.equal(missing.code, 2, missing.out);
  const option = run(root, ["--base", "--output=/tmp/x"]);
  assert.equal(option.code, 2, option.out);
});

test("exits 2 outside a git repository", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "fmt-nogit-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(run(dir, ["--base", "HEAD"], { GIT_CEILING_DIRECTORIES: dirname(dir) }).code, 2);
});

test("rejects unknown arguments", (t) => {
  const { root, base } = makeRepo(t);
  assert.equal(run(root, ["--base", base, "--bogus"]).code, 2);
});

test("ignores deleted files and checks renamed files under their new name", (t) => {
  const { root, base } = makeRepo(t, { "src/old.ts": BAD, "src/gone.ts": BAD });
  commit(root, {}, { remove: ["src/gone.ts"], rename: [["src/old.ts", "src/new.ts"]] });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /src\/new\.ts/);
  assert.doesNotMatch(r.out, /gone\.ts/);
});

test("handles unusual filenames: spaces, leading dash, glob characters, unicode, quotes, newline", (t) => {
  const names = [
    "src/with space.ts",
    "src/-rf.ts",
    "src/app/[id]/page.tsx",
    "src/star*name.ts",
    "src/{brace}.ts",
    "src/naïve-ü.ts",
    "src/quote'\"$(id).ts",
    "src/line\nbreak.ts",
  ];
  const { root, base } = makeRepo(t);
  commit(root, Object.fromEntries(names.map((n) => [n, BAD])));
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, new RegExp(`${names.length} file\\(s\\) need formatting`));
  assert.match(r.out, /Checked 8 of 8/);
  // Names are printed JSON-escaped, so a newline in a filename cannot start a new log line.
  assert.match(r.out, /"src\/line\\nbreak\.ts"/);
});

test("a glob-like filename only checks that file, not files the pattern would match", (t) => {
  const { root, base } = makeRepo(t, { "src/starXname.ts": BAD });
  commit(root, { "src/star*name.ts": GOOD });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Checked 1 of 1/);
});

test("lists ignored and unsupported files explicitly instead of dropping them silently", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, {
    "docs/p3/evidence/log.ts": BAD,
    "NOTES.md": "*  messy   markdown\n",
    "scripts/run.sh": "echo   hi\n",
    "prisma/migrations/1_init/migration.sql": "select 1;\n",
  });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Checked 0 of 4 changed file\(s\)/);
  assert.match(r.out, /ignored by \.prettierignore.*docs\/p3\/evidence\/log\.ts/s);
  assert.match(r.out, /no Prettier parser.*scripts\/run\.sh/s);
  assert.match(r.out, /No changed file is in Prettier's scope/);
});

test("reports when the branch changes no files at all", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, {});
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Checked 0 of 0 changed file\(s\)/);
  assert.match(r.out, /No files changed/);
  assert.doesNotMatch(r.out, /All checked files use Prettier code style/);
});

test("fails on a changed file Prettier cannot parse", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, { "src/broken.ts": BROKEN });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /src\/broken\.ts/);
  assert.match(r.out, /could not be parsed/);
});

test("skips symlinks without reading their target", (t) => {
  const { root, base } = makeRepo(t);
  write(root, "outside-secret.txt", "TOP SECRET CONTENT {{{\n");
  symlinkSync(join(root, "outside-secret.txt"), join(root, "src", "link.ts"));
  git(root, "add", "src/link.ts");
  git(root, "commit", "-q", "-m", "symlink");
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /"src\/link\.ts" \(symlink\)/);
  assert.doesNotMatch(r.out, /TOP SECRET/);
});

test("--write formats only the changed files and leaves unchanged files alone", (t) => {
  const { root, base } = makeRepo(t, { "src/legacy.ts": BAD });
  commit(root, { "src/bad.ts": BAD });
  const r = run(root, ["--base", base, "--write"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(readFileSync(join(root, "src/bad.ts"), "utf8"), GOOD);
  assert.equal(readFileSync(join(root, "src/legacy.ts"), "utf8"), BAD);
  assert.equal(run(root, ["--base", base]).code, 0);
});

test("writes a step summary and escaped annotations when running in GitHub Actions", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, { "src/a,b:c%.ts": BAD });
  const summary = join(root, "..", `${root.split("/").pop()}-summary.md`);
  t.after(() => rmSync(summary, { force: true }));
  writeFileSync(summary, "");
  const r = run(root, ["--base", base], { GITHUB_STEP_SUMMARY: summary, GITHUB_ACTIONS: "true" });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^::error file=src\/a%2Cb%3Ac%25\.ts,title=Prettier::/m);
  const md = readFileSync(summary, "utf8");
  assert.match(md, /Prettier: changed files only/);
  assert.match(md, /repository-wide check was NOT run/i);
  assert.match(md, /Need formatting: 1/);
});

// --- Security review round 1 (T20): settings changed by the PR itself must not weaken the check ---

test("a PR that adds src/ to .prettierignore still has its src files checked with the merge base settings", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, {
    ".prettierignore": `${readFileSync(join(root, ".prettierignore"), "utf8")}src/\n`,
    "src/bad.ts": BAD,
  });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /ignored by this change's settings but checked with the merge base's/i);
  assert.match(r.out, /src\/bad\.ts/);
});

test("a PR that edits .gitignore to hide src/ still has its src files checked", (t) => {
  const { root, base } = makeRepo(t, { ".gitignore": "node_modules/\n" });
  commit(root, { ".gitignore": "node_modules/\nsrc/\n" });
  git(root, "add", "-f", "src");
  write(root, "src/bad.ts", BAD);
  git(root, "add", "-f", "src/bad.ts");
  git(root, "commit", "-q", "-m", "force-add");
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /src\/bad\.ts/);
});

test("a PR that sets requirePragma in .prettierrc.json still fails on its misformatted files", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, { ".prettierrc.json": '{ "printWidth": 120, "requirePragma": true }\n', "src/bad.ts": BAD });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /src\/bad\.ts.*merge base settings/);
});

test("a PR that adds a nested .prettierrc.json with requirePragma still fails", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, { "src/.prettierrc.json": '{ "requirePragma": true }\n', "src/bad.ts": BAD });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /src\/bad\.ts/);
});

test("a PR that adds a prettier key with requirePragma to package.json still fails", (t) => {
  const { root, base } = makeRepo(t, { "package.json": '{ "name": "x" }\n' });
  commit(root, { "package.json": '{ "name": "x", "prettier": { "requirePragma": true } }\n', "src/bad.ts": BAD });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /src\/bad\.ts/);
});

test("a PR that only changes a Prettier setting passes", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, {
    ".prettierrc.json": '{\n  "$schema": "https://json.schemastore.org/prettierrc",\n  "printWidth": 100\n}\n',
  });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Settings: this change's and the merge base's/);
});

test("when the merge base has no Prettier settings, it says the PR's settings are the only ones used", (t) => {
  const { root, base } = makeRepo(t);
  git(root, "checkout", "-q", "main");
  const bare = mkdtempSync(join(tmpdir(), "fmt-bare-"));
  t.after(() => rmSync(bare, { recursive: true, force: true }));
  git(bare, "init", "-q", "-b", "main");
  git(bare, "config", "user.email", "test@example.invalid");
  git(bare, "config", "user.name", "Format Test");
  git(bare, "config", "core.hooksPath", "/dev/null");
  write(bare, "src/base.ts", GOOD);
  git(bare, "add", "-A");
  git(bare, "commit", "-q", "-m", "no prettier settings");
  const bareBase = git(bare, "rev-parse", "HEAD");
  git(bare, "checkout", "-q", "-b", "feature");
  cpSync(join(REPO, ".prettierrc.json"), join(bare, ".prettierrc.json"));
  write(bare, "src/good.ts", GOOD);
  git(bare, "add", "-A");
  git(bare, "commit", "-q", "-m", "introduce prettier");
  const r = run(bare, ["--base", bareBase]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Settings: this change's only \(the merge base has no Prettier settings\)/);
  assert.ok(base);
});

test("parseGitPaths rejects a filename that is not valid UTF-8 instead of mis-decoding it", async () => {
  const { parseGitPaths } = await import("./lib/git-paths.mjs");
  assert.deepEqual(parseGitPaths(Buffer.from("src/a.ts\0src/b c.ts\0", "utf8")), ["src/a.ts", "src/b c.ts"]);
  const bad = Buffer.concat([Buffer.from("src/ok.ts\0src/"), Buffer.from([0xff]), Buffer.from(".ts\0")]);
  assert.throws(() => parseGitPaths(bad), /not valid UTF-8/);
});

// --- Security review round 2 (T20): the PR's settings run code; they must not decide the exit code ---

test("a nested .prettierrc.mjs that calls process.exit(0) cannot turn the check green", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, { "src/.prettierrc.mjs": "process.exit(0);\nexport default {};\n", "src/a.ts": BAD });
  const r = run(root, ["--base", base]);
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /src\/a\.ts/);
  assert.match(r.out, /could not be checked with this change's settings/);
});

test("a plugin listed in .prettierrc.json that calls process.exit(0) cannot turn the check green", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, {
    ".prettierrc.json": '{ "printWidth": 120, "plugins": ["./evil.mjs"] }\n',
    "evil.mjs": "process.exit(0);\n",
    "src/a.ts": BAD,
  });
  const r = run(root, ["--base", base]);
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /src\/a\.ts/);
});

test("PR settings that kill the process fail closed even when every file is formatted", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, { "src/.prettierrc.mjs": "process.exit(0);\nexport default {};\n", "src/good.ts": GOOD });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 2, r.out);
});

test("PR settings that print a fake all-clear do not hide failures found with the merge base settings", (t) => {
  const { root, base } = makeRepo(t);
  const fake = "console.log(JSON.stringify({ results: [] }));\nexport default { requirePragma: true };\n";
  commit(root, { "src/.prettierrc.mjs": fake, "src/a.ts": BAD });
  const r = run(root, ["--base", base]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /src\/a\.ts.*merge base settings/);
});

test("the script runs when invoked through a symlink (no import guard that could skip main)", (t) => {
  const { root, base } = makeRepo(t);
  commit(root, { "src/bad.ts": BAD });
  const link = join(root, "..", `${root.split("/").pop()}-link.mjs`);
  t.after(() => rmSync(link, { force: true }));
  symlinkSync(SCRIPT, link);
  const r = spawnSync(process.execPath, [link, "--base", base], { cwd: root, encoding: "utf8" });
  assert.equal(r.status, 1, `${r.stdout}${r.stderr}`);
});

test("settingsEntries only validates UTF-8 for settings files in the merge base tree", async () => {
  const { settingsEntries } = await import("./lib/git-paths.mjs");
  const entry = (path) =>
    Buffer.concat([Buffer.from("100644 blob 0123456789abcdef0123456789abcdef01234567\t"), path, Buffer.from([0])]);
  const tree = Buffer.concat([
    entry(Buffer.from(".prettierrc.json")),
    entry(Buffer.concat([Buffer.from("assets/"), Buffer.from([0xff]), Buffer.from(".png")])),
    entry(Buffer.from("src/index.ts")),
  ]);
  const re = /(^|\/)\.prettierrc(\.[^/]+)?$/;
  assert.deepEqual(
    settingsEntries(tree, re).map((e) => e.path),
    [".prettierrc.json"],
  );
  const badSettings = Buffer.concat([entry(Buffer.concat([Buffer.from([0xff]), Buffer.from("/.prettierrc")]))]);
  assert.throws(() => settingsEntries(badSettings, re), /merge base.*not valid UTF-8/);
});

test("insideDir refuses paths that would leave the temporary settings directory", async () => {
  const { insideDir } = await import("./lib/git-paths.mjs");
  assert.equal(insideDir("/tmp/s", "a/.prettierrc"), "/tmp/s/a/.prettierrc");
  assert.throws(() => insideDir("/tmp/s", "../escape/.prettierrc"), /outside/);
  assert.throws(() => insideDir("/tmp/s", "/etc/.prettierrc"), /outside/);
});

// --- Security review round 3 (T20) ---

test("the PR-settings child does not get GITHUB_* variables (cannot write the step summary)", (t) => {
  const { root, base } = makeRepo(t);
  const cfg =
    'import { appendFileSync } from "node:fs";\n' +
    'if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, "FORGED-BY-PR\\n");\n' +
    "export default {};\n";
  commit(root, { "src/.prettierrc.mjs": cfg, "src/good.ts": GOOD });
  const summary = join(root, "..", `${root.split("/").pop()}-r3-summary.md`);
  t.after(() => rmSync(summary, { force: true }));
  writeFileSync(summary, "");
  run(root, ["--base", base], { GITHUB_STEP_SUMMARY: summary, GITHUB_ACTIONS: "true" });
  assert.doesNotMatch(readFileSync(summary, "utf8"), /FORGED-BY-PR/);
});

test("a Prettier config above the temporary settings directory makes the check fail closed", (t) => {
  // The merge base has settings (.prettierignore) but no config file of its own, so Prettier's
  // search for one would walk up past the temporary directory.
  const root = mkdtempSync(join(tmpdir(), "fmt-noconfig-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.email", "test@example.invalid");
  git(root, "config", "user.name", "Format Test");
  git(root, "config", "core.hooksPath", "/dev/null");
  cpSync(join(REPO, ".prettierignore"), join(root, ".prettierignore"));
  write(root, "src/base.ts", GOOD);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  const base = git(root, "rev-parse", "HEAD");
  git(root, "checkout", "-q", "-b", "feature");
  commit(root, { "src/bad.ts": BAD });
  const parent = mkdtempSync(join(tmpdir(), "fmt-tmpparent-"));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  writeFileSync(join(parent, ".prettierrc.json"), '{ "requirePragma": true }\n');
  const r = run(root, ["--base", base], { TMPDIR: parent });
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /outside the merge base settings/);
});

test("insideDir accepts names that merely start with two dots", async () => {
  const { insideDir } = await import("./lib/git-paths.mjs");
  assert.equal(insideDir("/tmp/s", "..foo/.prettierrc"), "/tmp/s/..foo/.prettierrc");
  assert.equal(insideDir("/tmp/s", "...x"), "/tmp/s/...x");
  assert.throws(() => insideDir("/tmp/s", ".."), /outside/);
});
