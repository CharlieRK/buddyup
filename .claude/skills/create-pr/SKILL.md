---
name: create-pr
description: Draft (and, only after explicit approval, open) a BuddyUp pull request for the current branch — find the real base branch, run the verify command, map every acceptance criterion to its test, check the TDD commit order, and write the title and body with an AI disclosure. Use when the user runs /create-pr.
argument-hint: [issue-number] [base=<branch>] [dry-run]
disable-model-invocation: true
---

# /create-pr — v1

Prepare the pull request for the **current branch** following `AGENTS.md` section 6. AGENTS.md is the
rulebook; this skill is the order of operations. If they disagree, AGENTS.md wins: point out the
conflict and ask.

Arguments (`$ARGUMENTS`): an optional issue number, `base=<branch>`, and `dry-run`.

**Dry-run mode** (`dry-run` in the arguments): do steps 1–6 and stop after showing the draft. It never
pushes, never runs `gh pr create`, and changes nothing on GitHub or in git. Say "dry run: nothing was
pushed" at the end.

## Steps

1. **Find the issue number.** Use the argument, else the branch name
   (`feature|fix|chore|docs/<n>-<desc>`). If neither gives one, ask. Never guess.
2. **Find the base branch** (the branch this PR should merge into). `main` is not always right: work is
   often stacked on an unmerged parent branch. Decide in this order and stop at the first match:
   1. `base=<branch>` from the user.
   2. The recorded parent in `docs/p3/handoff-to-haoran.md` (section "Branch parents": the row for
      the current branch gives the parent branch and the parent commit SHA). Check the SHA is an
      ancestor of `HEAD` (`git merge-base --is-ancestor <sha> HEAD`); if it is not, say the record is
      stale and go to the next rule. If the file doesn't exist, go to the next rule.
   3. Git ancestry: among `origin/main` and the local and remote branches that are ancestors of
      `HEAD`, find the one with the fewest commits between it and `HEAD`
      (`git rev-list --count <candidate>..HEAD`).
   If two candidates tie, or the result is not obvious, **show the candidates and ask**. Never silently
   guess. State the result: `Base: <branch> @ <short sha> (source: argument | handoff | ancestry)`.
   Use `<base>` for every command below: `git log <base>..HEAD`, `git diff --stat <base>...HEAD`.
3. **Check where the base lives.** Local branch names and GitHub branch names are different things:
   - `git ls-remote --heads origin <base>` (read only) tells you whether the base exists on GitHub.
     If `<base>` is `main`, use `origin/main` after `git fetch origin`.
   - If the base is a branch that is **not pushed**, you can still draft the PR. Report the dependency:
     "Parent `<base>` is not on GitHub. Push and open the parent's PR first (or tell me to retarget)."
     Do **not** push the parent, and do **not** fall back to `main` on your own.
   - If the base is another unmerged branch, this is a **stacked PR**: say which PR must merge first,
     and remind the user that after a squash-merge of the parent they must rebase with
     `git rebase --onto origin/main <parent-commit-sha> <this-branch>` and retarget the PR to `main`.
4. **Verify** in one command: `npm test && npx tsc --noEmit && npm run lint`. For P0 stories with UI add
   `npm run test:e2e` if it can run. If a check fails, stop and report the output. If one can't run
   (no database, no browser), say so; never write "passed" for something you didn't run.
5. **Gather facts** (read only):
   - `gh issue view <n>`: the acceptance criteria (AC) and their current checkboxes.
   - `git log --oneline <base>..HEAD` and `git diff --stat <base>...HEAD`: only this task's commits.
   - The tests in the diff, to map each AC to a test (`file › test name`). Read the test files; don't
     guess names.
6. **Check the TDD order.** Among commits in `<base>..HEAD` that mention `(#<n>)`, a `test(...)` commit
   must come before the first `feat(...)` or `fix(...)` commit. Warn if not. If the branch has no
   `feat`/`fix` commit (config or docs work), write "n/a (config or docs, no tests expected)".
7. **Draft the PR** and show it:
   - **Title:** the subject of the main `feat`/`fix` commit, without the Co-Authored-By trailer. If
     there is none, the main `chore`/`docs` commit.
   - **First line of the body:**
     - `Closes #<n>` only if **every** AC of the issue is satisfied by this branch and has a mapped
       test (or an explicit "n/a, config" reason).
     - Otherwise `Part of #<n>`, followed by a list of the outstanding requirements (each unmet AC,
       missing evidence, missing PRs, deferred work).
   - **Sections:** Summary; Base and merge order (base branch, whether it is pushed, parent PR that
     must merge first, rebase reminder); Acceptance criteria checklist (each AC with `file › test name`,
     checked only when covered); How it was tested (the commands from step 4 with their real results,
     plus anything not run and why); Screenshots (placeholder for UI changes: desktop and 360px);
     API changes (method, path, request body, responses) if `src/app/api` changed; AI disclosure
     (tool used, what it wrote, what the human reviewed or changed, TDD red commits first); the
     TDD-order result from step 6.
   - End the body with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
   - Reviewer: `CharlieRK`.
8. **Approval gate.** Ask: "Push `<branch>` and open this PR against `<base>`?" Do nothing until the user
   says yes in their own words. In dry-run mode, skip this step.
9. **Open it** (only after a yes, never in dry-run): refuse if the base is not on GitHub (step 3). Then
   `git push -u origin <branch>` and
   `gh pr create --base <base> --title "<title>" --body-file <file> --reviewer CharlieRK`.
   Write the body to a file in the scratchpad directory; never commit it. Report the PR URL.
10. **Remind** the user: run the `security-reviewer` sub-agent and paste its output as a PR comment;
    move the board card to In Review; note the merge order for stacked PRs.

## Constraints

- One branch, one issue per run. Stay in scope; suggest unrelated fixes instead of making them.
- Never push, force-push, create a PR, or change the issue/board without an explicit yes in this
  conversation. Dry-run mode never does any of these.
- Never push a parent branch for the user, and never retarget to `main` on your own.
- Don't open or print `.env`, and don't put tokens or secrets in the PR body.
- Don't add dependencies, and don't edit files; this skill only reads and drafts.
- Don't claim coverage, test results or reviews that don't exist.
