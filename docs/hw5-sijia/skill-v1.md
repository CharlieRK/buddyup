---
name: review-pr
description: Review one BuddyUp GitHub pull request read-only — read the PR, its linked issue and its diff, check them against the issue's acceptance criteria and AGENTS.md, and write a C.L.E.A.R. review draft for the user. Never posts, approves or merges. Use when the user runs /review-pr <number>.
argument-hint: <pr-number>
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Bash(gh pr view *), Bash(gh pr diff *), Bash(gh issue view *), Bash(git log *), Bash(git show *), Bash(git diff *)
---

# /review-pr — v1

Arguments: `$ARGUMENTS` (a pull request number). If there is no number, stop and ask for one.

Review that pull request for the user. `AGENTS.md` is the rulebook the PR is checked against.
This skill is **read-only**: it produces a review draft in the terminal and nothing else.

## Steps

1. **Read the PR.** `gh pr view <n> --json number,title,author,state,baseRefName,headRefName,body,files`.
   If the PR doesn't exist, stop and say so.
2. **Read the linked issue.** Find `Closes #<issue>` in the body and run `gh issue view <issue>`.
   Copy its acceptance criteria (AC). If there is no linked issue, say so in the review.
3. **Read the diff.** `gh pr diff <n>`. For files where the diff alone is not enough, read the file
   on the PR's head with `git show <head>:<path>` (run `git log` / `git show` only, never checkout).
4. **Check the change** against:
   - **Scope:** every changed file is needed by the linked issue (AGENTS.md §0.5).
   - **AC:** each AC is implemented and has a test named after it (AGENTS.md §4.2).
   - **Layering and API rules:** thin route handlers in the order auth → rate limit → body → Zod →
     service → response helpers; business rules in services (AGENTS.md §2.2, §2.3).
   - **Code style:** no `any`, no `!`, no `@ts-ignore` / `eslint-disable`, design tokens instead of
     hex or Tailwind palette colors (AGENTS.md §3, §5.2, §7).
   - **Security and accessibility** items from AGENTS.md §7 that the diff touches.
5. **Write the review** in this format:

   ```
   ## Review: #<n> <title>
   Verdict: Approve | Request changes | Comment

   C — Context:      what the PR does and which issue it closes
   L — Logic:        correctness of the main code paths
   E — Evidence:     tests that cover each AC
   A — Architecture: layering, conventions, dependencies
   R — Risks:        what could break; follow-ups

   Findings
   - <finding>
   ```

## Constraints

- **Read-only.** Never run `gh pr review`, `gh pr merge`, `gh pr comment`, `gh pr edit`, `git push`,
  `git checkout`, or edit any file. Posting the review is the user's decision, made after reading the
  draft.
- Don't run the test suite or install dependencies; this is a review of the diff.
- Never open or print `.env` or any secret.
- Report only what you actually read. If you couldn't check something, say so.

## Expected behavior

- `/review-pr` with no number → asks for the number and stops.
- `/review-pr 999` (no such PR) → says it doesn't exist and stops.
- `/review-pr <n>` → one review draft in the format above, ending with the verdict; nothing posted.
