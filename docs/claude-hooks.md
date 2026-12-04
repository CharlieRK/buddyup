# Claude Code hooks (#22)

Three hooks in `.claude/settings.json` turn rules from AGENTS.md into checks Claude Code runs
itself. The scripts are in `.claude/hooks/`, are plain Node (no dependencies) and never install
anything, contact the database, or deploy.

| Event | Script | What it does | Exit codes |
|---|---|---|---|
| `PreToolUse` (`Edit\|Write\|MultiEdit\|NotebookEdit`) | `protect-files.mjs` | Blocks edits to `.env*` files (except `.env.example`) and to existing Prisma migrations | `0` allow, `2` block (reason goes to Claude) |
| `PostToolUse` (`Edit\|Write\|MultiEdit`) | `lint-edited-file.mjs` | Runs ESLint and `prettier --check` on the edited file only | `0` clean or skipped, `2` problems (output goes to Claude), `1` bad input (non-blocking) |
| `Stop` | `test-gate.mjs` | Runs `npm test` once if Claude edited code this session; failing tests keep Claude working | `0` allow stop, `2` block stop (test output goes to Claude), `1` bad input (non-blocking) |

## Rules in detail

**PreToolUse safety guard**
- `.env` files: any file name starting with `.env` in any folder (`.env`, `.env.local`,
  `mobile/.env`, `.envrc`, ...) except `.env.example`. Case-insensitive.
- Migrations under `prisma/migrations/`: `migration_lock.toml`; any file that already exists;
  any new file inside a folder that already has a `migration.sql`; any path git already tracks
  (so deleting and re-creating a migration is still blocked). A brand-new migration folder is
  allowed. "Applied" is decided locally and on purpose conservatively: exists on disk or is
  tracked by git. The database is never asked.
- Paths are resolved before checking: relative paths, `..`, and symlinks, including dangling
  ones (a link to `.env` is blocked even before `.env` exists). Every path field of the tool
  input is checked. The hook never reads file contents, so it can't print a secret.
- Malformed input, an edit with no file path, or an unexpected error is blocked (fail closed).

**PostToolUse code quality**
- ESLint for `.ts .tsx .js .jsx .mjs .cjs`, using the project's `eslint.config.mjs`.
- Prettier `--check` for the same files plus `.css .json`, **only if the project has a Prettier
  config** (`.prettierrc*`, `prettier.config.*`, or a `prettier` key in `package.json`). `main`
  has none yet, so today only ESLint runs; once the Prettier PR (#44) lands, the check turns on
  for edited files only, so unformatted legacy files elsewhere never produce noise.
- Never writes files (`--fix` / `--write` are not used). Claude gets the output and fixes the file.
- Skips Markdown and other non-code files, `node_modules`, `.next`, `src/generated`, and any file
  outside the checkout Claude Code was started in (`$CLAUDE_PROJECT_DIR`), so a `node_modules`
  planted in `/tmp` or another repo is never executed. A missing ESLint or Prettier is skipped.
- ESLint and Prettier run as `node node_modules/<tool>/bin/...` without a shell, on every OS.

**Stop test gate**
- The PostToolUse hook records "code was edited" per session in the OS temp folder
  (`$TMPDIR/buddyup-claude-hooks/<session>.json`). The folder must be owned by you with mode
  `0700` or the state is ignored, and `npm test` only runs in folders inside the checkout, so a
  tampered state file on a shared `/tmp` can't make the hook run someone else's code.
  Read-only and docs-only turns never run tests.
- On Stop it runs `npm test` (Vitest, unit + integration with the database mocked) once. Pass:
  state is cleared. Fail: exit 2 with the last 60 lines of output, and the state is cleared so the
  suite only reruns after Claude edits code again.
- Loop protection: `stop_hook_active: true` with no new edits allows the stop; after 3 blocks in
  a row Claude may stop and the user sees a warning. Claude Code also caps stop-hook loops itself.
- If `node_modules` is missing it warns and allows the stop; it never runs `npm install`.

## What the hooks do NOT protect against

- **Bash and other programs.** The guard only sees Claude's file tools. `echo x > .env`,
  `sed -i`, `cp`, an editor, a git checkout, or a human can still change these files. Keep the
  `permissions.deny` rules for `.env`, the pre-commit Gitleaks hook (#44), code review, and CI.
- **Hard links** and files changed after the check (race) are out of scope.
- The "tracked by git" check is skipped if `git` is missing or fails; the on-disk checks still
  apply. If `npm test` outlives the 300s hook timeout, Claude Code ends the hook and the stop
  goes through.
- **A second stop after a failure goes through without re-running the tests.** A failed run
  clears the edit list (`roots: []`) so the gate can't loop. If Claude then stops again without
  editing code, the hook allows it and does not run `npm test`. That stop does **not** mean the
  tests pass: the last result Claude saw was the failure. Run `npm test` yourself (or rely on CI).
- Edits in a worktree Claude creates *inside* a session are outside `$CLAUDE_PROJECT_DIR`, so
  lint and the test gate skip them. Start `claude` in the worktree folder instead.
- **"Applied" is a local guess.** An untracked migration that you already applied with
  `prisma migrate dev` is protected only because it exists on disk; a migration applied from
  another clone and never committed is unknown to the hook.
- `MultiEdit` is not documented in the hooks reference; it is in the matchers in case the tool
  exists in your version and uses `file_path`.
- Hooks run with your user permissions. Review `.claude/` changes in PRs like any other code.
- **`.claude/settings.json` holds both `permissions` (the deny rules, #44 chain) and `hooks`
  (this file).** When the two branches meet, keep both top-level keys in one file; resolving the
  conflict with "ours" or "theirs" silently drops the deny rules or the hooks.

## Running the tests

```bash
npm run test:hooks        # node --test, 62 tests, temp folders and fake ESLint/Prettier binaries
```

62 tests on macOS (62 pass). On Linux the run shows 61 pass, 1 skipped: "matches migration paths
case-insensitively" only runs on a case-insensitive file system, so it is skipped on
`process.platform === "linux"`.

## Trying the hooks in a real session

Start Claude Code **in the project folder** (`$CLAUDE_PROJECT_DIR` must point at this checkout),
run `npm ci` once, then accept the workspace trust prompt; `/hooks` lists the three hooks.

1. PreToolUse: ask Claude to *add a comment line to `.env.example`* (allowed), then to *create
   `.env.local` with `DEMO=1`* (blocked with the reason). For migrations: ask Claude to create
   `prisma/migrations/20990101000000_hook_demo/migration.sql` with `-- demo` (allowed, new),
   then to change that file (blocked as applied). Afterwards remove only the demo file and its
   now-empty folder: `rm prisma/migrations/20990101000000_hook_demo/migration.sql && rmdir
   prisma/migrations/20990101000000_hook_demo`. Never delete `prisma/migrations` itself: it holds
   the real migrations. (`rmdir` fails on a non-empty folder, so nothing else can go with it; on a base with no
   migrations yet, `rmdir prisma/migrations` then removes the empty folder the demo created.)
2. PostToolUse: ask Claude to create `src/lib/hook-demo.ts` containing
   `export function demo(value: any) { let x = value; return x; }`. ESLint reports
   `no-explicit-any` and `prefer-const`; Claude fixes them.
3. Stop: ask Claude to add `src/lib/hook-demo.test.ts` with a test that expects `1 + 1` to be `3`
   and to stop without running tests. The Stop hook runs `npm test`, blocks, and Claude sees the
   failure. At the end remove exactly those two files:
   `rm src/lib/hook-demo.ts src/lib/hook-demo.test.ts`, then check `git status --short` is empty.

Screenshots of a real session (Claude Code v2.1.335, 2026-12-03) firing each hook are in
[`docs/claude-hooks/`](claude-hooks/): `/hooks` list (`t37-10`), `.env.local` blocked (`t37-11`),
migration edit blocked (`t37-12`), ESLint feedback and fix (`t37-13`), Stop blocked on a failing
test (`t37-14`), demo files removed with exact paths and the tree clean (`t37-15`).

Debugging: `claude --debug` writes hook runs to `~/.claude/debug/<session-id>.txt`; set
`"disableAllHooks": true` in `.claude/settings.local.json` to switch them off locally.
