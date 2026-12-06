# Formatting: ESLint + Prettier (issue #2, CI stage 1)

## What each tool does

| | ESLint (`npm run lint`) | Prettier (`npm run format:check`) |
|---|---|---|
| Question it answers | Is the code **correct and safe**? (hooks rules, unused variables, Next.js rules, a11y basics, TypeScript rules) | Is the code **laid out the standard way**? (line breaks, indentation, quotes, commas) |
| Config | `eslint.config.mjs` (`eslint-config-next` core-web-vitals + typescript) | `.prettierrc.json` + `.prettierignore` |
| Fixes | Some rules auto-fix; most need a person | Always fixable with `--write`, never changes behaviour |

They do not overlap: the resolved ESLint config enables **no** formatting rules (checked for T20 with
`eslint --print-config`), so `eslint-config-prettier` is not needed. If someone later adds a stylistic
ESLint rule (`indent`, `quotes`, `@stylistic/*`, ...), add `eslint-config-prettier` instead, so the
two tools never disagree.

## Settings

- Prettier **3.10.1**, pinned exactly in `devDependencies` (the `latest` tag on npm in Dec 2026; 4.x is
  alpha only). It has no runtime dependencies and supports Node >= 14, so Node 24 is fine.
- `.prettierrc.json`: `printWidth: 120`. Everything else is Prettier's default, which already matches
  the code: double quotes, semicolons, 2-space indent, trailing commas. Width 120 is how the code is
  written today. Of the 167 files in `src/` and `e2e/`, it would reformat 68 (865 changed lines).
  Width 100 would reformat 103 files (2,670 lines) and width 80 would reformat 149 (7,147 lines).
- `.prettierignore` (Prettier also reads `.gitignore`) keeps out:
  - dependencies, build output, coverage and test reports
  - generated files (`src/generated/`, `next-env.d.ts`, `*.tsbuildinfo`) and `package-lock.json`
  - `prisma/migrations/`, because applied migrations are immutable
  - `docs/` (evidence, session logs, homework write-ups, mockups) and all `*.md`
  - `.claude/`, because issue #22 is editing it in parallel
  - `mobile/`
- File types with no Prettier parser (`.sh`, `.toml`, `.prisma`, `.svg`, dotfiles such as
  `.gitignore`) are never checked.

## Commands

| Command | What it does |
|---|---|
| `npm run format:check` | Checks the **whole repository**. Fails today (see below). |
| `npm run format` | Rewrites the whole repository. **Do not run it while the migration below is open**: it would touch files on other people's branches. |
| `npm run format:check:changed -- --base origin/main` | Checks only the files your branch changes (what CI runs). |
| `npm run format:changed -- --base origin/main` | Formats only those files. Run it before pushing. |
| `npm run test:scripts` | Tests for the changed-files script (36 cases). It names the test file directly, because `node --test` exits 0 when a glob matches nothing. |

## What CI checks now: changed files only (temporary)

The `lint` job runs ESLint, then `scripts/format-check-changed.mjs`:

- On a **pull request** it compares against `github.event.pull_request.base.sha`. On a **push to
  main** it compares against `github.event.before`.
- It takes the merge base of that commit and HEAD, then lists every added, copied, modified, renamed
  or type-changed file (`git diff --name-only -z`). Deleted files are not checked. A renamed file is
  checked under its new name.
- Each file is reported as checked, ignored, no parser, or skipped (symlink, not a regular file).
  A changed file is never dropped without a line in the log.
- It fails (exit 1) on any file that is misformatted or that Prettier cannot parse.
- It also fails (exit 2) when `--base` is missing, starts with `-`, or is not a commit in the clone.
  That covers a shallow checkout, the all-zero SHA of a new branch, and a force-pushed `before`.
  An error can never exit 0. The job checks out with `fetch-depth: 0` for this reason.
- If the branch changes no file in Prettier's scope, the job passes and says so in the log and the
  step summary ("Checked 0 of N changed file(s)"). The summary always says that the
  repository-wide check was **not** run.
- **Settings come from both sides.** The checkout's Prettier settings belong to the PR under review:
  `.prettierrc*`, `.prettierignore`, `.gitignore`, a `prettier` key in any `package.json`, and
  `.editorconfig`, in any directory. A PR could weaken them, for example by ignoring `src/` or
  setting `requirePragma`. Loading a JavaScript config or a plugin also runs the PR's code, which
  could call `process.exit(0)`. So:
  1. When the merge base has Prettier settings, the script reads them from git objects into a
     temporary directory and checks every changed file with them first, in its own process. That
     process alone decides the exit code.
  2. The PR's settings are then used in a **child process**. Its report can only add failures. If
     the child crashes, exits early, or prints an unusable report, the check exits 2. The child gets
     no `GITHUB_*`, `ACTIONS_*`, `RUNNER_*` or `INPUT_*` variables, so it cannot write the step
     summary or set variables for later steps.
  3. The merge-base pass only uses config files inside its temporary directory. If Prettier would
     pick up a config from a directory above it, the check exits 2. A `.git` marker stops the
     `.editorconfig` search there.
  4. `--write` is for local use and is not a gate. It formats with the PR's settings before the
     temporary directory exists.

  Every changed file must pass under **both** the merge base's settings and the PR's. A file that the PR's settings newly ignore is still checked with the merge
  base's settings, and the log lists it. A PR that changes only settings passes. Reformat the code in
  a follow-up PR, after the new settings are on the base branch. The first PR that introduces
  Prettier (this one) has no merge-base settings, and the log says that only its own settings were
  used.
- A filename that is not valid UTF-8, or a listed file that is missing from the working tree, stops
  the check with exit 2. It is never skipped silently.
- The lint job checks out with `persist-credentials: false`, so the read-only token is not left in
  `.git/config` while code from the PR runs.
- A changed file is checked **whole**: if you touch a file that was never formatted, you format all
  of it. Use `npm run format:changed` and commit the result separately (`style: ...`), so the
  review diff stays readable.

### Limits of this check

- It covers only changed files, and Markdown and `docs/` are out of scope (see Settings).
- The workflow and the script run from the PR's own checkout, like every `pull_request` check. A PR
  can edit `.github/workflows/ci.yml` or `scripts/format-check-changed.mjs` to switch the check off.
  Review catches that, and the planned ruleset with required checks and a review on `main` enforces
  it (`docs/security.md` §1.2). The script does not try to defend against it.
- If the merge base used a JavaScript Prettier config that imports other repository files, reading it
  from the temporary directory fails, and the step exits 2. That fails closed. Today the config is
  JSON.
- When the merge base has **no** Prettier settings, only the PR's settings are used, in the child
  process. A PR could then fake its report. That applies only to the PR that introduces Prettier.
  After this PR is merged, `main` always has settings.
- The PR controls `package.json` and the lockfile, so it could also install a different `prettier`.
  That is the same class of risk as editing the workflow.

### Why not the whole repository yet

Measured for T20 on `chore/2-prettier-ci` (Dec 1, 2026), with the settings above:

- `npm run format:check` fails on **69 files**.
- 68 of them are files that the unmerged branches under this one (PRs #42 → #37 → #38 → #39 → #40,
  then T19) add or change compared with `main`. The 69th is `tsconfig.json`, which is on `main`.
- Reformatting them now would mean rewriting most of `src/` while Haoran's branches are open. Every
  one of those branches would then conflict.

So the gate starts with the files each change touches. That has a consequence: a PR from this
stack to `main` lists those 68 files as changed, so **its Prettier step fails until they are
formatted**. That is the check doing its job, not a false red.

## Switching to the full-repository check

1. Merge the open feature branches (both people's) into `main`, or agree on a quiet window.
2. On a fresh branch from `main`, run `npm run format` once. Commit **only** that output, with the
   message `style: format the repository with Prettier (#2)`. Check that the diff has formatting
   changes only (`npm test`, `npx tsc --noEmit`, `npm run lint` must still pass).
3. Add that commit's SHA to `.git-blame-ignore-revs`, so `git blame` skips it.
4. In `.github/workflows/ci.yml`, replace the changed-files step with
   `- run: npm run format:check`. `fetch-depth: 0` can then go back to the default.
5. Keep `npm run format:check:changed` for local use, or delete the script and its tests.
6. Ask anyone with an open branch to merge `main` and run `npm run format`, so only their own files
   change.

Until step 4 is done, do not describe the repository as "Prettier-clean". Only the files each PR
changes are checked.
