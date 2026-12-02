# /fix-issue skill changelog

Each change in v2 comes from something that went wrong, or was missing, in the real v1 run on
issue #7 (API only). Evidence points at the exported session log
([`logs/task1-v1.md`](logs/task1-v1.md), line numbers) and the screenshots in
[`screenshots/`](screenshots/).

- v1: [`skill-v1.md`](skill-v1.md) (commit `ac92807`)
- v2: [`.claude/skills/fix-issue/SKILL.md`](../../.claude/skills/fix-issue/SKILL.md)

## v2 (2026-12-01): after task 1 (#7, create activity API)

### 1. Red phase passed with 0 tests run (most important)

- **Problem.** All four new test files crashed on import ("Failed to resolve import …"), so
  vitest reported `Test Files 4 failed`, `Tests no tests`. Claude still called it "the expected
  red state" (log L180) and claimed the tests "fail on the missing code, not on a typo in the
  tests" (L210–212), which nobody could check because no assertion ever ran. In Green all 30
  passed, so none of them was ever seen failing for its own reason.
  Evidence: `05-task1-red-b.png`, `06-task1-green-a.png`.
- **Change.** Step 6 now adds empty stubs for every imported module (real exports, no logic),
  and Red only counts when every new test runs and fails on an assertion or the stub's error.
  Import errors mean "fix the stubs and run again". The report says "N failed, 0 passed" per file.
- **Why.** A red test that never executes proves nothing about the test. Stubs with no logic
  aren't implementation, so committing them with the tests still follows AGENTS.md §4.1.

### 2. An unplanned stop between Red and Green

- **Problem.** After committing the red tests, Claude stopped and asked "Should I continue?"
  (L214–218). v1 only planned one stop (plan approval), but didn't say "don't stop again". The
  session ended there and Green only happened days later, after a manual "Continue … from step
  7" (L227).
- **Change.** Step 4 now says plan approval is the only planned stop; steps 5–9 run without
  asking again unless something blocks the work or conflicts with the plan.
- **Why.** The plan already covered the tests and the files. A second stop adds no review value
  and splits one task across sessions.

### 3. Surface check was noise on an API-only run

- **Problem.** The plan printed all five AC × three surfaces (L46–78), and the report printed
  them again (L281–296). Almost every cell was "Not in this run", "Same" or "N/A". The one
  useful fact, "the endpoint is reusable by the app as is", was repeated five times.
  Evidence: `04-task1-surface-plan-a.png`.
- **Change.** Step 3 shows table rows only for in-scope AC that change UI; everything else is
  one line. The report only lists surface changes since step 3.
- **Why.** The check exists to catch desktop/mobile differences in UI work. On API work it
  should cost one line, so it still gets read when it matters (task 2 is UI).

### 4. OpenAPI was not in the skill

- **Problem.** AGENTS.md §2.3 requires every new endpoint to update the OpenAPI spec (#18).
  Claude raised it on its own (L160–161) and then wrote the endpoint summary in the report
  (L305–309), but v1 never mentioned it, so a run that missed it would have passed the skill.
- **Change.** Step 4 lists the OpenAPI change for new or changed endpoints; step 9 carries the
  endpoint summary when the spec doesn't exist yet.
- **Why.** The skill should encode the repo's definition of done, not rely on the model
  remembering AGENTS.md.

### 5. PR base branch was undefined

- **Problem.** Step 5 lets the user name a base branch (we used `chore/23-fix-issue-skill`), but
  step 9 just said "open a PR". Claude offered to push and open the PR (L319) without noticing
  that a PR to `main` would include the unmerged base branch's commits. The user had to stop it
  (L325–327). Evidence: `07-task1-report-d.png`.
- **Change.** Step 5 remembers the base; step 9 opens the PR against it and says when it isn't
  `main`.
- **Why.** Branching from a non-main base is our normal case until PR #29 merges.

### 6. Empty arguments rendered as "issue #" (minor)

- **Problem.** Running `/fix-issue` with no number turned the heading into "Implement GitHub
  issue #" with nothing after it. Claude still stopped and asked both times (L18–20; rerun in
  `03-task1-no-arg.png`), so the behavior was right, but the first time it credited AGENTS.md
  instead of the skill.
- **Change.** v2 prints `$ARGUMENTS` on its own line and says "If there are no arguments, stop
  and ask for the issue number" before anything else.
- **Why.** Cosmetic, but the skill's own text shouldn't read as broken.

### Also added from the run (made explicit, not a failure)

- **Prerequisite stubs** (step 4). Claude had to ask how to handle the missing `lib/db.ts` and
  `session.ts` (L152–159). v2 asks it to propose typed `TODO(#n)` stubs in the plan.
- **Refactor touching tests** (step 7). The refactor commit `d221959` edited a test file; Claude
  said the assertion was unchanged (L241–242). v2 makes that explanation required.
- **Values the PRD doesn't set** (step 9). Claude picked description ≤ 500 and location ≤ 120
  and said so (L310–311). v2 lists this in the report on purpose.

## v2 in a real run: task 2 (#7, create activity UI)

Log: [`logs/task2-v2.md`](logs/task2-v2.md). Screenshots `09`–`12`.

| v2 change | v1 run (task 1) | v2 run (task 2) |
|---|---|---|
| 1. Red must run every test | `Tests no tests`: all 4 files crashed on import (L180) | "All 44 new tests ran and failed on the stub error … 0 passed, no import errors" (L548). Rerun at the red commit: `Tests 44 failed \| 351 passed` (`10-task2-red-b.png`) |
| 2. Only one planned stop | Stopped after Red to ask "Should I continue?" (L214–218) | Went from the Red commit straight into Green (L562). Its two other stops were real conflicts the v2 rule allows (below) |
| 3. Shorter surface check | 5 AC × 3 surfaces, mostly "Not in this run", printed twice | Rows only for UI AC, with real desktop/mobile differences: two columns + sticky preview vs one column, 44px targets, wrapping chips (L16–58). Report: "Surfaces: unchanged from step 3" (L1438) |
| 4. OpenAPI in the skill | Only raised because of AGENTS.md | Stated in the plan (L151) and the report (L1479): no endpoint change, #18 not there yet |
| 5. PR base branch | Offered a PR without noticing the base; the user had to stop it (L319, L325) | "The PR would target origin/feature/7-create-activity, not main, and be retargeted to main once that merges" (L1493–1495) |
| 7. Test edits explained | Refactor edited a test; explanation optional | Both test edits explained and committed on their own: Toast fake-timer setup (L1249–1272) and the layout test's `params` typing (L1282) |

**The two stops in task 2 were the right kind.** Step 5's teammate check found that Sijia's
unmerged `feature/4-auth-foundation` already had the tokens, fonts, `Button` and `Field` the plan
was going to write (L185–222). After rebasing onto her branch, the approved E2E plan no longer
worked, because `/activities/new` is now behind real auth (L251). Both times it stopped with
options instead of duplicating her work or weakening the auth guard. That is the "unless
something blocks you or conflicts with the plan" exception in v2 step 4.

**Also seen:** it ignored a "run this Next.js upgrade" instruction that appeared in dev-server
output, because the instruction came from tool output rather than the user (L1347).

### What v2 still gets wrong (next version or a hook, not changed for HW5)

- **Verification wasn't one command.** After fixing a `tsc` error it reran E2E on its own, so the
  full chain never ran in one go. It said so itself (L1393). The user reran the whole chain
  (`11-task2-green-*.png`). Fix: "if you change code during step 8, rerun the whole command", or
  a Stop hook that runs it.
- **The teammate check ran after creating the branch** (L185). It should run before step 5
  creates anything.
- **Environment noise:** a denied `rm -rf .vitest` left an untracked folder (L551–557; the
  folder should be git-ignored), and a dead dev server made E2E flaky until it was restarted
  (L1359–1376).

### Kept from v1 (worked in the real run)

- Plan-then-wait held even in auto mode (L163–164).
- Base-branch handling and the teammate-branch check: it found `feat/auth-hw4`, confirmed no
  file overlap, and ignored the old `test/*` branches (L92–96).
- Ask before push (L319); scoped runs report `Part of #7` (L82, L317).
