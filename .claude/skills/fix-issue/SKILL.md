---
name: fix-issue
description: Implement one BuddyUp GitHub issue end to end — read the issue, plan, check desktop web / mobile web / app coverage, write and commit failing tests, implement, verify, and report. Use when the user runs /fix-issue <number>.
argument-hint: <issue-number> [scope note]
disable-model-invocation: true
---

# /fix-issue — v2

Arguments: `$ARGUMENTS` (an issue number, then an optional scope note such as "API only" or
"Base branch: <name>"). If there are no arguments, stop and ask for the issue number.

Implement that issue following `AGENTS.md`. AGENTS.md is the rulebook; this skill is the order
of operations. If they disagree, AGENTS.md wins: point out the conflict and ask.

## Steps

1. **Read the issue.** Run `gh issue view <n>`. If it doesn't exist or has no acceptance
   criteria (AC), stop and ask. With a scope note, only the AC in that scope count as done.
2. **Explore (read only, no edits).** Read the matching user story in `docs/PRD.md`, the mockup
   named in the issue (`docs/mockups/*.png`), the AGENTS.md sections that apply, and the existing
   code you will touch.
3. **Check the three surfaces.** Desktop web (≥1024px), mobile web (360–430px), app (`mobile/`).
   - For each **in-scope AC that changes UI**, show one table row: what each surface needs
     (layout, touch targets, what differs between desktop and mobile).
   - Everything else gets **one line**, not a row per AC: e.g. "API only: no UI this run. App:
     N/A (stretch); the endpoint is reusable as is (JSON, no web-only behavior)."
   - The app is `N/A (stretch)` unless the issue has the `mobile-app` label or `mobile/` exists.
4. **Plan, then wait.** List: AC → files to create/change → tests to write (unit, component,
   route, E2E). Also list:
   - Missing prerequisites from other issues (e.g. `lib/db.ts` before #1) and the typed stub
     you propose, marked `TODO(#n)`.
   - For a new or changed endpoint: the OpenAPI change (AGENTS.md §2.3). If the spec (#18)
     doesn't exist yet, say so; the report will carry the endpoint summary instead.

   Stop and wait for approval. **This is the only planned stop:** once approved, run steps 5–9
   without asking again, unless something blocks you or conflicts with the plan.
5. **Branch.** From up-to-date `main`, or the base branch the user names:
   `feature/<n>-<short-desc>` (or `fix/`, `chore/`). Remember the base; step 9 uses it. If a
   file you need was changed recently by someone else on an unmerged branch, stop and ask.
6. **Red.** Write tests named after the AC (`it("... (US-04 AC3)")`). Then add **empty stubs**
   for every module the tests import: real exports and types, bodies that
   `throw new Error("not implemented")` or return a placeholder. No logic.
   Run the tests. Red only counts when **every new test runs and fails on an assertion or the
   stub's error**. "Cannot find module" or "Failed to resolve import" means 0 tests ran: fix
   the stubs and run again. Report "N failed, 0 passed" per file.
   Commit the tests and stubs only: `test(<scope>): add failing tests for <feature> (#<n>)`.
7. **Green.** Replace the stubs with the minimum code to pass. Don't change test assertions;
   if a test is wrong, explain why before touching it. Commit: `feat(<scope>): <summary> (#<n>)`.
   Refactor with tests green if needed: `refactor(<scope>): <summary> (#<n>)`; if a refactor
   touches a test file, say what changed and that the assertions didn't.
8. **Verify** in one command: `npm test && npx tsc --noEmit && npm run lint`.
   For P0 stories with UI in scope, add `npm run test:e2e` (runs `desktop` and `mobile`).
9. **Report.**
   - AC → covering test (file and test name), marked done / partial / not done
   - Surfaces: only what changed since step 3
   - Stubs, mocks, values you picked that the PRD doesn't set, and anything left for another
     issue (including the OpenAPI summary if #18 hasn't landed)
   - Then ask whether to push and open a PR. Only after a yes: push, and open the PR **against
     the base branch from step 5**. If that base isn't `main`, say so: the PR is retargeted to
     `main` once the base merges. The body starts with `Closes #<n>` (or `Part of #<n>` if the
     run was scoped) and copies the AC checklist.

## Constraints

- One issue per run. Stay in its scope; suggest unrelated fixes in the report instead.
- Never commit tests and implementation together. Never weaken or delete a test to pass.
- Don't add dependencies, open `.env`, or push / open a PR without asking.
- Until #1 lands, code against `@/lib/db` and mock it in tests (AGENTS.md §2.2).
