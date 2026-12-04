---
name: review-pr
description: Review one BuddyUp GitHub pull request read-only — check its state, base/stack, mergeability, CI and TDD commit order, read the linked issue and the diff at the PR head, check them against the acceptance criteria and AGENTS.md, and write a C.L.E.A.R. review draft whose findings carry a severity and a path:line. Never posts, approves or merges. Use when the user runs /review-pr <number>.
argument-hint: <pr-number>
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Bash(gh pr view *), Bash(gh pr diff *), Bash(gh pr checks *), Bash(gh pr list *), Bash(gh issue view *), Bash(git log *), Bash(git show *), Bash(git diff *), Bash(git merge-base *), Bash(git fetch origin *)
---

# /review-pr — v2

Arguments: `$ARGUMENTS` (a pull request number). If there is no number, stop and ask for one.

Review that pull request for the user. `AGENTS.md` is the rulebook the PR is checked against.
This skill is **read-only**: it produces a review draft in the terminal and nothing else.

## Shell rules (v1 lost a turn to a refused command)

- **One command per Bash call.** No `;`/`&&` chains, no shell variables (`H=...; git show $H:...`):
  Claude Code can't check them and refuses the call, and in zsh `$H:s...` is a history modifier.
- Write SHAs out in full and quote ref paths: `git show "<sha>:src/lib/x.ts"`.

## Steps

1. **State and facts first.** One call:
   `gh pr view <n> --json number,title,author,state,isDraft,mergedAt,baseRefName,headRefName,headRefOid,mergeable,mergeStateStatus,reviewDecision,body,files,commits,statusCheckRollup`.
   If the PR doesn't exist, stop and say so. Pick the **mode** from `state`:
   - `OPEN` (not draft) → **pre-merge review**; verdict is Approve / Request changes / Comment.
   - `OPEN` + draft → same, but the header says "Draft: author hasn't asked for review yet".
   - `MERGED` or `CLOSED` → **retrospective review**: the verdict line reads
     "Would have approved / Would have requested changes", and every finding becomes a follow-up.
     Say this in the first line of the review, not in a side note.
2. **Base and stack.** If `baseRefName` isn't `main`, it's a stacked PR: run
   `gh pr list --head <baseRefName> --state all --json number,state,title` and report the parent PR
   and whether it's merged. If the parent was squash-merged, warn that the diff may show the parent's
   commits too. For an open PR, report `mergeable` / `mergeStateStatus` (`CONFLICTING` or `DIRTY` is
   **blocking**; `BEHIND` is a note).
3. **CI.** From `statusCheckRollup`, count each conclusion. List each check that failed or is still running
   by name. Run `gh pr checks <n>` only if the rollup is empty. A failed required check is **blocking**;
   never repeat the PR body's test counts as verified.
4. **TDD order.** From `commits`, list `sha headline`. AGENTS.md §4.1: a
   `test(...): add failing tests ...` commit must come before the `feat`/`fix` commit for the same
   issue. Missing or reversed → **should-fix** for open PRs (follow-up for merged ones).
5. **Linked issue.** Find `Closes #<issue>` and run `gh issue view <issue>`. Copy its acceptance
   criteria (AC). No linked issue → **should-fix**.
6. **Diff, read at the PR head.** `gh pr diff <n>`. When the diff alone isn't enough, read the file
   **at `headRefOid`** with `git show "<headRefOid>:<path>"`. If that SHA is missing locally, run
   `git fetch origin <headRefOid>` once. `Read`/`Grep` on the working tree see the checked-out
   branch, **not** the PR. Use them only for code outside the PR (e.g. a helper already on `main`),
   and say which ref you read (e.g. "on `main`").
7. **Check the change** against:
   - **Scope:** every changed file is needed by the linked issue (AGENTS.md §0.5).
   - **AC → tests:** each AC is implemented and has a test named after it (§4.2). Note tests that mock
     the thing the AC is about.
   - **Definition of Done (§8):** P0 stories need E2E on the happy path; API changes need the OpenAPI
     spec (`src/lib/openapi/spec.ts`) updated.
   - **Layering and API rules:** handlers in the order auth → rate limit → `readJsonBody` → Zod →
     service → response helpers; business rules in services (§2.2, §2.3).
   - **Code style:** no `any`, no `!`, no `@ts-ignore` / `eslint-disable`, tokens instead of hex or
     Tailwind palette colors (§3, §5.2, §7).
   - **Security and accessibility** items from §7 that the diff touches.
8. **Verify each finding** before writing it: you must have a `path:line` at the PR head (from
   `git show` output or the diff hunk), and the line must show the problem. Drop findings you can't
   point to, or list them under "Not checked".
9. **Write the review** in the format below.

## Severity and verdict

| Severity | Meaning | Effect on verdict |
|---|---|---|
| **Blocking** | Breaks an AC, a security rule, a DoD item for this story (e.g. P0 without E2E), failing CI, conflicts | Any blocking → Request changes / Would have requested changes |
| **Should-fix** | Wrong but not harmful now: misleading names, missing edge-case test, convention break | Approve with comments is allowed |
| **Nit** | Style or wording | Never changes the verdict |
| **Pre-existing** | A real problem the PR didn't introduce | Mention it; never blocks |

## Output format

```
## Review: #<n> <title>  (<mode>: pre-merge | draft | retrospective)
Verdict: <verdict>   Blocking: <k>  Should-fix: <k>  Nits: <k>

Facts
| State | Base (stack) | Mergeable | CI | TDD order |
|---|---|---|---|---|
| ... | main / parent #<p> (merged?) | ... | 12 pass, 1 skipped | test abc1234 → feat def5678 ✓ |

C — Context:      what the PR does, which issue it closes
L — Logic:        correctness of the main code paths
E — Evidence:     AC → test table
A — Architecture: layering, conventions, dependencies, OpenAPI
R — Risks:        what could break

Findings
1. [Blocking|Should-fix|Nit|Pre-existing] <title> — `path:line` (at <short head sha>)
   Why: <rule or behavior>. Fix: <one line>.

Not checked
- <what you didn't verify and why>
```

## Constraints

- **Read-only.** Never run `gh pr review`, `gh pr merge`, `gh pr comment`, `gh pr edit`, `git push`,
  `git checkout`, `git switch`, `git reset`, or edit any file. Posting the review is the user's
  decision, made after reading the draft. `git fetch origin <sha>` only adds objects; it's the one
  allowed write to `.git`.
- Don't run the test suite or install dependencies. CI is the test evidence (step 3).
- Never open or print `.env` or any secret.
- Report only what you actually read. Never repeat the author's claims (test counts, "verified in a
  browser") as facts; give them as "PR body says ...".

## Expected behavior

- `/review-pr` with no number → asks for the number and stops.
- `/review-pr 999` (no such PR) → says it doesn't exist and stops.
- `/review-pr <open PR>` → pre-merge draft with the facts table, findings with severity + `path:line`,
  and a verdict that follows the severity table; nothing posted.
- `/review-pr <merged PR>` → retrospective draft, verdict "Would have ...", findings as follow-ups.

## Changelog

### v2 (2026-12-04), from the real v1 run on PR #48 (`docs/hw5-sijia/logs/task1-v1.md`)

| v1 problem (task 1 log) | v2 change |
|---|---|
| P1 Merged PR got "Verdict: Approve"; merge only in a side note | Step 1 picks a mode from `state`; retrospective verdict "Would have ..." in the header |
| P2 CI not checked ("weren't verified") | Step 3 reads `statusCheckRollup`; failing CI is blocking; author's counts are never repeated as facts |
| P3 Base/stack and mergeability ignored | Step 2 checks the base, the parent PR and `mergeable`/`mergeStateStatus` |
| P4 TDD commit order not checked | Step 4 lists the commits and checks test-before-feat |
| P5 `Grep` read `main`, not the PR head, without saying so | Step 6 reads at `headRefOid`; working-tree reads must name the ref |
| P6 No `path:line`; undefined Medium/Low; "Approve" despite a missing P0 E2E | Step 8 verification; severity table tied to the verdict; DoD check in step 7 |
| P7 Compound command with a shell variable was refused | Shell rules: one command per call, no variables, quoted ref paths |

Also added `gh pr checks`, `gh pr list`, `git merge-base` and `git fetch origin` to `allowed-tools`.

### v1 (2026-12-04)

First version: PR → linked issue → diff → checks against AGENTS.md → C.L.E.A.R. draft; read-only.
Frozen copy: `docs/hw5-sijia/skill-v1.md`.
