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

<!-- Sijia: add at least 3 short entries (date, done, next, blockers). If you sent updates on
WeChat, copy them here or add the files under standups/ and link them. -->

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

<!-- Sijia: what went well, what didn't, what you changed for Sprint 2. -->
