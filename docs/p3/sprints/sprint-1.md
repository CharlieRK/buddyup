# Sprint 1: core flow (Nov 21 – Nov 28, 2026)

## Planning (Nov 20)

Agreed in the proposal (`docs/p3/proposal.md`, "Timeline" and "Proposed work split", PR #29).

**Sprint goal:** a signed-in student can create an activity, find it on Explore, open it and
request to join, and the host can approve. Every feature is built test-first, with the red tests
committed before the implementation.

| Issue | Story | Owner |
|---|---|---|
| #4, #5 | Sign-up with a university email, log in and out with Auth.js | Sijia |
| #6 | Profile setup and editing | Sijia |
| #10, #11 | Request to join and withdraw; approve and decline | Sijia |
| #7 | Create activity form and API | Haoran |
| #8 | Explore feed with category and date filters | Haoran |
| #9 | Activity detail page | Haoran |

Setup carried into the sprint: `CLAUDE.md` with @imports, hooks, `.mcp.json`, Neon, Vercel, CI
skeleton. Thanksgiving (Nov 26) is in this sprint, so we planned a lighter load.

## Standups

### Haoran

> Reconstructed on Dec 6 from the git history; no written update was kept in Sprint 1 (see
> [README](README.md#how-we-ran-standups)). The git history shows activity on two days only, so
> there are two entries, not three.

- **Nov 25:** committed the red tests for the create activity API (#7) on
  `feature/7-create-activity`. Blocker: no database yet (#1), so the tests mock `@/lib/db`.
- **Nov 26:** HW5 (due Dec 7) built the first version of the `/fix-issue` skill (#23) on
  `chore/23-fix-issue-skill`, which P3 reuses. #7 implementation moves to after Thanksgiving.

### Sijia

> Reconstructed on Dec 7 from the git history (branch `feat/auth-hw4`). I did not write or send any
> update during Sprint 1. The history shows work on one day only (Nov 24), so there is one entry,
> not three. This is below the 3 standups the course asks for, and it can't be fixed afterwards.
> "Next" and "Blockers" describe what the history shows, not a plan I wrote down at the time.

- **Nov 24** (my HW4 session; the code counts toward #4):
  - **Done:**
    - `CLAUDE.md` created with `/init` (`e65253f`), refined (`2255d6c`), and project permission
      rules added (`12cadd6`).
    - Sign-up Zod schema, test-first: red `63655f2` → test correction `ab56440` (password length
      counted in code points, explained in the commit) → green `bb92b72`.
    - bcrypt password helpers: red `5e46fab` → green `77e0c8d` → refactor `f5c1daf` (one shared
      byte-length policy).
    - HW4 session logs and reflection (`01e44b8`).
  - **Next:** Auth.js sign-up and log in (#4, #5) on top of this. In the history this started only
    on Nov 30, in Sprint 2.
  - **Blockers:** #29 was not merged, so there was no shared `main` to build on, and there was no
    database yet (#1). The work stayed on its own branch and was not in a PR during Sprint 1.

No other commits by me between Nov 21 and Nov 28.

## Outcome

| Planned | Status at Nov 28 |
|---|---|
| Auth (#4, #5) | Password helpers and the sign-up schema done test-first on Nov 24 (red → green → refactor commits). Auth.js wiring moved to Sprint 2 |
| Create activity (#7) | Red tests committed Nov 25. Implementation moved to Sprint 2 |
| Profile, Explore, detail, join requests (#6, #8, #9, #10, #11) | Not started. Moved to Sprint 2 |
| `/fix-issue` skill (#23) | v1 written (HW5) |

Nothing from Sprint 1 was merged to `main` by Nov 28. The core flow was built and merged in Sprint 2
(Dec 1 – Dec 4, PRs #37, #38, #41, #45, #47, #48).

## Retrospective (Nov 28)

### Haoran

> Written down on Dec 6.

- **Went well:** the PRD, the issues with testable acceptance criteria and AGENTS.md were ready
  before any code, so both of our Claude Code sessions started from the same rules. TDD from the
  first commit (Sijia's auth helpers, my #7 tests).
- **Didn't go well:** we committed to the full core flow in a week that also had HW4, HW5 and
  Thanksgiving, and almost nothing merged. The P3 deadline was unclear (Dec 8 or Dec 16), which made
  it hard to plan.
- **Changes for Sprint 2:** extend Sprint 2 to Dec 9, the last day both of us can work; write a
  task guide for Sijia with one Claude Code prompt per task (`docs/p3/handoff-sijia.md`); send a
  written update file on WeChat whenever something is ready for the other partner.

### Sijia

> Written on Dec 7, after the sprint. There was no retro meeting on Nov 28. I first drafted these
> points on Dec 1 in a local file.

- **Went well:**
  - The HW4 session gave #4 a tested start. The schema and the password helpers have red → green
    → refactor commits, and the Sprint 2 sign-up work reused them.
  - When a red test was wrong (bytes vs code points), I fixed the test in its own commit and wrote
    why, instead of quietly changing it.
  - The PRD, mockups, issues with acceptance criteria and AGENTS.md were ready, so `/init` and the
    first Claude Code session started from clear rules.
- **Didn't go well:**
  - I worked on P3 on one day only. Most of my Sprint 1 issues (#4, #5, #6, #10, #11) moved to
    Sprint 2.
  - My work was not in a PR, so Haoran could not see it or review it during the sprint.
  - I wrote no standups. The gap is permanent; this section and the entry above are written later.
  - We had no database and no merged `main` (#29 was open the whole sprint), and I did not push to
    change that.
- **What I changed for Sprint 2:**
  - Publish work early as Draft PRs, even before the database exists (#37–#42 on Dec 1).
  - Build against clear store contracts that fail closed, so features don't wait for #1.
  - Write a short standup on each working day (Dec 1, 2 and 3 were written on the day).
  - Keep an evidence log while working, not at the end.
