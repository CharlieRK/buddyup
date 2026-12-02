---
name: create-pr
description: Draft (and, only after explicit approval, open) a BuddyUp pull request for the current branch — find the real base branch (stacked or squash-merged parents included), pick a reviewer who is not the author, run the verify command on a clean cache, map every acceptance criterion of every linked issue to its test, check the TDD commit order, write the title and body with an AI disclosure, then verify the created PR. Use when the user runs /create-pr.
argument-hint: [issue-number[,issue-number...]] [base=<branch>] [reviewer=<login>] [draft] [dry-run]
disable-model-invocation: true
---

# /create-pr — v3

Prepare the pull request for the **current branch** following `AGENTS.md` section 6. AGENTS.md is the
rulebook; this skill is the order of operations. If they disagree, AGENTS.md wins: point out the
conflict and ask.

Arguments (`$ARGUMENTS`): optional issue numbers (`24` or `24,23`), `base=<branch>`, `reviewer=<login>`,
`draft`, `dry-run`.

- **`reviewer=<login>`**: the GitHub login to request a review from (step 4). Never the PR author.
- **`draft`**: open the PR as a Draft (`gh pr create --draft`). Without it, ask in the approval gate
  whether it should be a Draft; never decide silently.
- **`dry-run`**: do steps 1–9 and stop after showing the draft. Never pushes, never runs
  `gh pr create`/`gh pr edit`, changes nothing on GitHub or in git. End with "dry run: nothing was pushed".

Inputs are only what every teammate has: tracked files, git history, and GitHub metadata read with `gh`.
Never require a local, untracked or git-ignored file (personal notes, handoffs, scratch files). If the
user points at one, it may inform the draft, but a missing file is never an error and never changes a
decision on its own.

## Steps

1. **Find the issue numbers.** Use the arguments, else the branch name
   (`feature|fix|chore|docs/<n>-<desc>`), plus every other `(#<n>)` that appears in the commit subjects of
   `<base>..HEAD` (step 2). List them all: one branch may serve several issues (e.g. config for #24 and a
   skill for #23). If none is found, ask. Never guess.
2. **Find the base branch.** Decide in this order and stop at the first match:
   1. `base=<branch>` from the user.
   2. GitHub PR metadata: if this branch already has a PR (`gh pr list --head <branch> --state open
      --json number,baseRefName`), its `baseRefName`.
   3. Git ancestry: among `origin/main` and remote branches that are ancestors of `HEAD`, the one
      with the fewest commits to `HEAD` (`git rev-list --count <candidate>..HEAD`).
   Ties or unclear results: **show the candidates and ask**. State
   `Base: <branch> @ <short sha> (source: argument | PR metadata | ancestry)`.
3. **Check the base and its PR state** (read only, after `git fetch origin`):
   - Exists on GitHub? `git ls-remote --heads origin <base>`. If not: draft only, report "Parent `<base>` is
     not on GitHub", never push the parent, never fall back to `main` on your own.
   - Is the base a PR head? `gh pr list --head <base> --state all --json number,state,mergedAt`.
     - **Open parent PR → stacked PR.** Name the parent PR that must merge first, and add to the body:
       "Merge #<parent> first; after its squash merge, retarget this PR to `main`."
     - **Merged parent (squash-only `main`).** The parent's commits are *not* ancestors of `main`, so a
       PR against `main` would show them again, and a PR into the merged branch has a live "Merge" button
       that lands the code on a dead branch. **Recommend** rebasing and targeting `main`:
       `git rebase --onto origin/main <old-parent-tip-or-fork-point> <this-branch>`, then base `main`
       (or `gh pr edit <n> --base main` for an existing PR). Find the fork point with
       `git merge-base <this-branch> origin/<base>` and show `git log --oneline` of what will be replayed.
       **Ask the user**; the rebase, the force-push it needs, and the retarget are their decision, never
       done by this skill. If they keep the merged branch as a temporary base, the body must start its
       "Base and merge order" section with: "**Do not merge** until this PR is retargeted to `main`;
       don't delete `<base>` before then." If the merged branch was deleted, stop and ask.
   - Show what the PR will contain: `git log --oneline <base>..HEAD` and `git diff --stat <base>...HEAD`.
     If it includes commits that belong to another PR, stop and ask.
4. **Choose the reviewer** (read only). The author is the login that will own the PR: the existing PR's
   `author.login` (`gh pr view <branch> --json author`) if there is one, else `gh api user --jq .login`.
   Decide in this order:
   1. `reviewer=<login>` from the user. If it equals the author (case-insensitive), refuse it and ask:
      GitHub rejects self-review requests.
   2. Existing PR: the logins already in `reviewRequests` or with a submitted review, minus the author.
   3. Repository collaborators with push access, minus the author and bots:
      `gh api repos/{owner}/{repo}/collaborators --jq '[.[] | select(.permissions.push) | .login]'`
      (`{owner}/{repo}` from `gh repo view --json nameWithOwner`). Use the result only if **exactly one**
      login remains.
   Zero or several candidates, or the API call fails: **show the candidates and ask**; never pick one.
   In dry-run, list the candidates, mark the reviewer "unresolved", and go on. Never hard-code a login.
   State `Reviewer: <login> (source: argument | existing PR | collaborators | user choice)`.
5. **Check for an existing PR for this branch**: `gh pr list --head <branch> --state all --json number,state,url,isDraft,baseRefName`.
   If one is open, don't create another: offer to update its body (`gh pr edit`) instead. If one was
   closed or merged, say so and ask.
6. **Verify** in one command: `npm test && npx tsc --noEmit && npm run lint` (add `npm run test:e2e` for
   P0 UI stories if it can run). Report each command's real exit code and these details:
   - **Tests:** quote the `Test Files … Tests …` line. "No test files found" (exit 0 through
     `--passWithNoTests`) means **0 tests ran**: write that, never "tests passed".
   - **Stale Next.js types:** if `tsc` fails only in `.next/types/**` or `.next/dev/types/**` (for example
     "Cannot find module '../../src/app/…/route.js'" for a route that isn't on this branch), it's a cache
     from another branch, not a code error. Clean-cache check, non-destructive and reversible, with paths
     that exist in any terminal: `mv .next ../.next-stale-<timestamp>` → `npx next typegen` →
     `npx tsc --noEmit` → `mv .next ../.next-clean-<timestamp>` → `mv ../.next-stale-<timestamp> .next`.
     Report both results ("exit 2 on stale cache, exit 0 clean") and the two sibling folders, which the
     user may delete. Never `rm -rf .next`, never edit tracked files. Any error outside `.next/` is a real
     failure: stop and report it.
   - **Lint:** a warning from git-ignored output (e.g. `coverage/`) is environmental; say where it came from.
   - Anything not run (no database, no browser): say so and why.
7. **Gather facts** (read only): `gh issue view <n>` for **each** issue (AC and checkboxes); the tests in
   the diff, read from the files, to map AC → `file › test name`.
8. **Check the TDD order.** Among commits in `<base>..HEAD` mentioning each issue, a `test(...)` commit
   must come before the first `feat(...)`/`fix(...)`. Warn if not. Config/docs only: "n/a (config or docs,
   no tests expected)". If a later commit deletes a test added by a red commit, flag it (AGENTS.md §4.1).
9. **Draft the PR** and show it:
   - **Title:** the subject of the main `feat`/`fix` commit (else the main `chore`/`docs` commit).
   - **First line:** `Closes #a, Closes #b` only for issues whose **every** AC is met here with a mapped
     test (or "n/a, config"); otherwise `Part of #n` for that issue. Then "Outstanding requirements": each
     unmet AC, missing evidence, dependent PRs, deferred work, per issue.
   - **Sections:** Summary; Base and merge order (from step 3, with the rebase/retarget recommendation and,
     for a temporary base, the "Do not merge" line); one AC checklist per issue; How it was tested (step 6
     results, exactly as observed); Screenshots or evidence paths (desktop + 360px for UI); API changes if
     `src/app/api` changed; AI disclosure; TDD-order result.
   - **AI disclosure** (fill every line; leave the placeholder visible until the user answers):
     ```
     - Tools: <e.g. Claude Code (model), sub-agents/skills/MCP servers actually used>
     - What AI wrote: <files or parts, red commits first>
     - Human review: <who reviewed what, what was changed by hand>
     - Estimated AI-generated share: <N>% (estimated by <author login>)
     ```
     Ask the user for the percentage in the approval gate. **Never invent or compute it yourself.** If they
     decline, write "not estimated". If commits were cherry-picked, add publication SHAs ← originals.
   - End with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Show the reviewer from step 4.
10. **Approval gate.** Ask, in one message: "Push `<branch>` and open this PR against `<base>` [as a
    Draft], reviewer `<login>`? What AI-generated percentage should the disclosure state?" Also ask for
    any unresolved base or reviewer choice. Do nothing remote until the user says yes in their own words.
    Skipped in dry-run.
11. **Open it** (only after a yes): refuse if the base isn't on GitHub, or if the reviewer equals the author.
    `git push -u origin <branch>` (normal push; never `--force`). Write the body to a temporary file outside
    the repo (never commit it), then
    `gh pr create [--draft] --base <base> --head <branch> --title "<title>" --body-file <file> [--reviewer <login>]`
    (`--reviewer` only when one was approved). **Don't parse gh's output** (it can end with hint lines).
    Read the result back:
    `gh pr view <branch> --json number,url,state,isDraft,baseRefName,headRefName,author,reviewRequests`.
12. **Verify the created PR** against what was approved: head, base, draft status, reviewer requested and
    not the author, state open. Report a table with the number and URL; report any mismatch and stop
    (don't fix it silently).
13. **Remind** the user: run the `security-reviewer` sub-agent and post its output as a PR comment; move
    the board card; for stacked PRs, the merge order and the retarget step after each parent's squash merge.

## Constraints

- Remote operations (push, PR create/edit, issue/board changes) only after an explicit yes in this
  conversation. Never force-push, merge, rebase, retarget, or push a parent branch on your own.
- Don't add dependencies or edit tracked files; this skill reads, drafts and (after a yes) publishes.
- Don't open or print `.env`; no tokens or secrets in the PR body.
- Don't claim coverage, test results, reviews, percentages or screenshots that don't exist.

## Changelog

**v3 (2026-12-01)**, from Haoran's C.L.E.A.R. review of PR #42
(<https://github.com/CharlieRK/buddyup/pull/42#pullrequestreview-6143973771>, CHANGES_REQUESTED):
- **Reviewer is not hard-coded** (review item E1, and the security-reviewer table in the same review): v2
  always requested `CharlieRK`, so on Haoran's own PRs it would ask the author to review their own PR and GitHub
  would reject it. v3 adds `reviewer=<login>`, else existing PR reviewers, else the single collaborator with
  push access who isn't the author; refuses the author; asks when it's ambiguous (new step 4).
- **No local-only inputs** (E2): v2 step 2.2 read `docs/p3/handoff-to-haoran.md` and
  `docs/p3/integration-guide-for-haoran.md`, which exist only on Sijia's machine (they're excluded from git),
  so on Haoran's machine it silently fell back. v3 uses the branch's PR `baseRefName`, then ancestry, and
  says that a missing local file is never an error.
- **Merged parent → recommend rebase onto `main`** (E3): v2 recommended keeping a squash-merged branch as
  the base, which has a working "Merge" button into a dead branch. v3 recommends
  `git rebase --onto origin/main <fork-point> <branch>` + retarget, asks the user, and if a temporary base is
  kept, always writes "Do not merge until retargeted to `main`" (review section A).
- **Portable cache paths** (E5): v2 moved `.next` to `<scratchpad>`, which doesn't exist in a plain terminal;
  v3 uses `../.next-stale-<timestamp>` and `../.next-clean-<timestamp>`.
- **AI disclosure** (team requirement, applied with the above): adds tools, human review, and an estimated
  AI-generated percentage that the user states in the approval gate; the skill never invents it.
- Kept: stacked PRs, `dry-run`, the approval gate, `disable-model-invocation: true`.
- Item E4 (PowerShell `GITHUB_PAT` setup) was fixed in `docs/setup.md` §7, not in this skill.


**v2 (2026-12-01)**, from the first real run (PR #42) and from publishing PRs #37–#41 the same day:
- **`draft` option:** v1 always opened a ready PR; the user had to ask for `--draft` by hand in the approval reply.
- **Stale `.next` types:** `tsc` exited 2 on `chore/24-claude-code-extensibility` because `.next/types` came
  from a later branch; v1 could only "stop and report". v2 adds the reversible clean-cache check (it gave exit 0).
- **Zero tests ≠ passing:** `npm test` exited 0 with "No test files found" on a config-only branch; v1's
  wording would have reported that as passed.
- **Squash-merged parents:** the base, PR #29's branch, had already been squash-merged into `main`; v1 only
  knew "unmerged parent → stacked PR". v2 checks the parent PR's state and explains the temporary base.
- **Existing PR check:** v1 would try `gh pr create` even if the branch already had a PR.
- **Reliable PR URL:** a script that took the last line of `gh pr create` output got a hint message instead
  of the URL and wrote it into five PR bodies; v2 reads the PR back with `gh pr view --json`.
- **Several issues per branch:** the branch served #24 and #23, but v1 said "one branch, one issue per run";
  v2 handles several issues and `Part of` per issue when AC are incomplete.
- **Post-create verification:** v2 checks head, base, draft and reviewer, which had to be done by hand after #42.
- Also: flags red tests deleted by later commits (found by the security review of #38).

**v1 (2026-12-01):** initial skill, used in a dry run (`docs/p3/evidence/t12-01-create-pr-dry-run.png`).
