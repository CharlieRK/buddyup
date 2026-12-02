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

### Kept from v1 (worked in the real run)

- Plan-then-wait held even in auto mode (L163–164).
- Base-branch handling and the teammate-branch check: it found `feat/auth-hw4`, confirmed no
  file overlap, and ignored the old `test/*` branches (L92–96).
- Ask before push (L319); scoped runs report `Part of #7` (L82, L317).
