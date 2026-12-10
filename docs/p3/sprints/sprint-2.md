# Sprint 2: second role + Claude Code mastery (Nov 29 – Dec 9, 2026)

## Planning (Nov 29; replanned Dec 3)

**Sprint goal:** finish the Sprint 1 carry-over, add the second role (reports and the admin
dashboard), and have every required P3 item done, reviewed and merged by Dec 9:
- the Claude Code features (hooks, skills, MCP, sub-agents, `CLAUDE.md`, worktrees);
- writer/reviewer PRs with C.L.E.A.R.;
- all 8 CI stages green.

| Area | Issues | Owner |
|---|---|---|
| Carry-over: auth, profile, join requests | #4, #5, #6, #10, #11 | Sijia |
| Carry-over: create activity, Explore, detail | #7, #8, #9 | Haoran |
| Second role: reports and admin dashboard | #16, #17 | Sijia |
| Database, seed, deploy | #1, #20, #3 | Haoran |
| CI pipeline and security gates | #2, #19 | Sijia |
| Claude Code: hooks, `/create-pr`, `.mcp.json`, sub-agents | #22, #23, #24 | Sijia |
| Claude Code: `CLAUDE.md` + @imports and memory, `/fix-issue`, worktrees and reviews | #21, #23, #25 | Haoran |
| OpenAPI docs, README with Mermaid diagram, landing page, TopNav | #18, #27, #54, #46 | Haoran |

**Dec 3 replan (#51, #53):** the deadline is Dec 16, not Dec 8, but Sijia can't work after Dec 9.
So Sprint 2 still ends Dec 9 and must include her part of the deliverables. Dec 10–13 is stretch
scope and Dec 14–15 is polish.

## Standups

### Haoran

| Date | Update | Summary |
|---|---|---|
| Dec 1 | [`docs/p3/handoff-sijia.md`](../handoff-sijia.md) | Sijia's task guide for Dec 1–9: every task she owns, in order, each with a Claude Code prompt |
| Dec 3 | [`standups/2026-12-03-haoran-update.md`](standups/2026-12-03-haoran-update.md) | New timeline; #36 and #43 fixed after her review; PRs waiting for her review; what her AI needs to know about the database guard and Vercel |
| Dec 3 | Reply to Sijia's 14 handoff questions (sent on WeChat) | Merge order, who wires the stores, hooks owner, AI review key, docs submission |
| Dec 4 | [`standups/2026-12-04-haoran-update.md`](standups/2026-12-04-haoran-update.md) | #36 merged; why #43 lost her approval; what to expect when she rebases her stack; notes on #56 |
| Dec 4 | [`standups/2026-12-04-haoran-merge-guide.md`](standups/2026-12-04-haoran-merge-guide.md) | How to resolve the `docs/security.md` conflicts on #41, #44, #61 |
| Dec 4 | [`standups/2026-12-04-haoran-review-requests.md`](standups/2026-12-04-haoran-review-requests.md) | Her stack is merged; my PRs that need her approval, and the order |
| Dec 4 | [`standups/2026-12-04-haoran-review-47-58.md`](standups/2026-12-04-haoran-review-47-58.md) | #47 and #58 ready for review |
| Dec 6 | Below | |
| Dec 7 | [`docs/p3/blog/guide-for-sijia.md`](../blog/guide-for-sijia.md) | Everything Sijia needs to finish by Dec 9: review #67 (create form reset, #66), her blog sections, standups, retro and reflection |

**Dec 6.**
- **Done:**
  - all MVP PRs merged; production shows the real BuddyUp;
  - #62 (`CLAUDE.md` imports), #63 (create activity body cap) and #64 (#25 evidence) merged;
  - #65 opened with the memory, skill and MCP evidence and refreshed rules docs, CI green.
- **Next:** activate the AI PR review (`ANTHROPIC_API_KEY`); sprint docs (this folder); blog and
  reflection.
- **Needs Sijia:** review #65 on Monday; her standups, retro and blog part by Dec 9.

### Sijia

> **Where these come from.** Dec 1, Dec 2 and Dec 3 were written on the day, in my own standup log
> (a local file, not committed). Here they are shortened, with the facts unchanged. Dec 4 and
> Dec 5 were **not** written on the day: I reconstructed them on Dec 7 from my dated work log and
> the GitHub review times, so they are progress notes, not standups. Dec 7 is written today. I did
> no P3 work on Nov 29 or Dec 6. Dates are PST; GitHub shows UTC, so evening events can appear one
> day later there.

| Date | How it was written | Counts as a standup |
|---|---|---|
| Dec 1 | On the day (evening) | Yes |
| Dec 2 | On the day | Yes |
| Dec 3 | On the day, updated twice the same day | Yes |
| Dec 4 | Reconstructed on Dec 7 | No |
| Dec 5 | Reconstructed on Dec 7 | No |
| Dec 7 | On the day | Yes |

**Dec 1** (covers Nov 30 and Dec 1)
- **Completed:**
  - Nov 30: foundation (API response helpers, session stub, design tokens, `Button`/`Field`),
    sign-up with Auth.js (#4), log in / log out / route protection (#5), CI pipeline (#2),
    `.mcp.json` (GitHub + Playwright MCP), the `security-reviewer` and `test-writer` sub-agents
    (#24), and `/create-pr` v1 (#23). Reviewed and approved #29 (C.L.E.A.R.).
  - Found a `NextRequest` runtime bug in the Auth.js route that the unit tests missed, by calling
    the real dev server. Fixed it with a red test first (`d6ed1a6` → `b4a127e`).
  - Dec 1: join / withdraw (#10), approve / decline (#11), reports (#16), admin dashboard (#17,
    built in a separate git worktree in parallel with the security gates #19), API body hardening,
    profile (#6). All test-first against fail-closed stores, because there was no database yet.
  - Published six stacked Draft PRs, #37–#42. #42 was opened by a real `/create-pr` run, and what
    that run showed went into v2 (`7955013`).
  - `security-reviewer` ran on every PR. On #38 it found that a fix commit had deleted a failing
    test; I restored it as a new red commit, then fixed the code (`6f1033d` → `f09c839`).
  - Reviewed Haoran's #35 (approved) and #36 (changes requested: the integration test deletes
    every row in whatever `TEST_DATABASE_URL` points at, with no guard).
- **Next:** answer Haoran's reviews, rebase the stack after #35 and #36 merge.
- **Blockers:** no database (#36 not merged), `package.json` conflicts with #35/#36, my buttons
  need Haoran's activity pages (#7–#9), no reviews from Haoran on #37–#42 yet.

**Dec 2**
- **Completed:**
  - Fixed Haoran's review findings on #38, #39 and #41 with red → green pairs, including the
    pg-adapter serialization error he found on real Postgres (`b08756d` → `ee07650`).
  - `/create-pr` v3 (`6a410c7`) and the Windows setup step, from his review of #42.
  - Added AI disclosure to #37–#42. Saved four lessons to Claude Code auto-memory.
  - Opened Draft #44: pre-commit Gitleaks hook (83 behaviour checks), Prettier check on changed
    files, a guarded real-database step in CI, and the AI review workflow (not activated yet).
  - Reviewed #43 (seed): changes requested, the same unguarded destructive test as #36.
- **Next:** final documents (evidence map, reflection, blog part, video script), kept local.
- **Blockers:** #36/#43 guard and index (Haoran); re-reviews of #38, #39, #41, #42 and a first
  review of #44; the `ANTHROPIC_API_KEY` secret and Vercel deploys (#3).

**Dec 3** (Sprint 2 now runs to Dec 9, #51 / PR #53)
- **Completed:**
  - Wrote a handoff for Haoran's Claude Code session with the status of every PR and 14 open
    questions. He answered all 14 the same day.
  - Reviewed #52 and #53 (approved), #36 (changes requested: the migration step could follow
    `DIRECT_DATABASE_URL` to the wrong database, which I reproduced with fake URLs) and #43
    (approve after #36's fix). Re-approved #43 and approved #55 (`/fix-issue`) later that day.
  - Hooks (#22): PreToolUse guard, PostToolUse ESLint, Stop test gate, with 62 hook tests written
    first. PR #56 reviewed and merged by Haoran.
  - Integrated my stack by merging each parent into its child (no force push) and fixed the #38
    conflict after #37's squash merge. Haoran merged #42, #37, #38, #39, #40, #41 and #44 that
    evening.
  - Ran Haoran's `/fix-issue` skill on a #19 follow-up: plan, my approval, then PR #61 (merged).
  - Late evening (added on Dec 7 from the GitHub times): approved #59 (README), #60 (Haoran's
    store bindings: 15 real-database tests passed in CI), #45 (create activity), #58 and #47.
- **Next:** review the rest of Haoran's PRs after he syncs them; final documents.
- **Blockers:** none new. The AI review still needed the API key.

**Dec 4** (reconstructed on Dec 7, not a standup)
- **Completed:** re-approved #49 (TopNav; the earlier approval was dismissed after a rebase) and
  approved #57 (landing), #48 (activity detail) and #50 (OpenAPI), each with a C.L.E.A.R. review
  and a check that every PR contained only its issue's commits. All four merged that day. That
  finished the web MVP on `main`.
- **Next:** wait for Haoran's evidence PRs.
- **Blockers:** none.

**Dec 5** (reconstructed on Dec 7, not a standup)
- **Completed:** approved #62 (`CLAUDE.md` imports, including `@docs/security.md`), #63 (body cap
  on create activity, a follow-up I had raised on #50) and #64 (worktree and review evidence;
  I checked its counts against the GitHub API). In the evening, approved #65 (memory, MCP and skill
  evidence). #65 includes Haoran's run of my `/create-pr` skill, so both skills have now been used
  by the other partner.
- **Next:** blog and sprint docs.
- **Blockers:** none.

**Dec 7**
- **Completed:**
  - Reviewed and approved #67 (the create form reset, #66). I re-ran the TDD order locally:
    red `222cbfa` → green `2a0631d`, red `3358533` → green `0853630`. The second pair came from
    the automated AI review on this PR (run 47694758484): it found that the form came back stale
    if the host left before the POST returned. Haoran wrote a failing test for it and fixed it.
    This is the first time I saw our AI review stage (#44) find a real edge case. Haoran merged #67.
  - Wrote my four blog sections (`docs/p3/blog/draft.md`) and these sprint notes, on
    `docs/28-sprint-docs` (not pushed yet).
- **Next:** my individual reflection; push this branch so Haoran can open the docs PR; review
  that PR before Dec 9, my last working day.
- **Blockers:** none. `main` needs one approval and authors can't approve their own PRs, so
  everything that needs my approval has to be ready by Dec 9.

## Outcome (as of Dec 8)

- **Merged:** 28 PRs (#29–#64), every one reviewed by the other partner
  (`docs/p3/worktrees-and-reviews.md`).
- **Web MVP live:** https://buddyup-omega.vercel.app
- **CI:** install, lint (ESLint + Prettier), typecheck, test with coverage (95% lines, gate 70%),
  build, E2E, Gitleaks, npm audit and CodeQL are all required checks on `main`. Vercel adds preview
  and production deploys.
- **AI PR review running:** after the API account was funded on Dec 6, run 47692898605 reviewed #65
  (6 turns, about $0.08) and github-actions[bot] posted the C.L.E.A.R. comment
  (https://github.com/CharlieRK/buddyup/pull/65#issuecomment-7463614691). The earlier failures were
  an unfunded API account, not the workflow.
- **Merged on Dec 7:** #65 (evidence for #21, #23, #24, now closed) and #67 (create form reset, #66).
- **Merged on Dec 7:** #68 (this folder, the blog, both reflections, the showcase draft).
- **Blog published on Dec 8:** https://dev.to/charlierk/two-students-two-claude-code-sessions-one-production-app-building-buddyup-1plk
- **Still open:** the video and the showcase form (#28).

## Retrospective (Dec 9)

### Haoran

> Drafted on Dec 6; to be confirmed at the Dec 9 retro.

- **Went well:**
  - Owning features end to end and reviewing each other's PRs kept reviews balanced (23 / 28).
  - The writer/reviewer split caught real bugs: the test-database guard and `DIRECT_DATABASE_URL`
    on #36 and #43, the `/create-pr` reviewer bug on #42.
  - Update files written for the other partner's Claude Code saved a lot of re-explaining.
- **Didn't go well:**
  - Stacking PRs on each other's unmerged branches. Every squash merge broke the PRs above it, and
    rebasing them cost most of Dec 4.
  - We left the AI review key and the sprint docs to the end.
- **Change next time:** branch from `main` only, merge small PRs daily, and set up every CI secret in
  week 1.

### Sijia

> **Preliminary retrospective as of Dec 7.** Sprint 2 ends on Dec 9, so this is not the final retro
> and doesn't describe a meeting. Things still open on Dec 7: the docs PR for #28 (blog, sprint docs,
> reflections) and its review, publishing the blog, and my reflection. I'll update this section on
> Dec 9 if something changes.

- **Went well:**
  - **Worktrees and clear contracts cut down parallel conflicts.** I built the admin dashboard (#17)
    and the security gates (#19) at the same time in two worktrees from one base, and they merged
    with no shared files. Haoran's task guide gave each of us our own files. My store files had a
    written contract at the top, so Haoran could bind all four stores to the database (#60) without
    touching my service code, and his 15 real-database tests passed in CI.
  - **TDD with sub-agents.** `test-writer` drafted the red commits for #4, #5, #6, #10, #11 and #19.
    `security-reviewer` found a deleted test on #38, which I restored as a new red commit. Three
    times a bug found outside the unit tests became a red → green pair first.
  - **Skills and hooks were used for real, by both of us.** `/create-pr` went v1 → v2 → v3 from a
    real run and from Haoran's review, and he used it for #65. I used his `/fix-issue` for #61. The
    PreToolUse hook (#56) stops Claude's file tools from editing protected `.env` files and applied
    migrations while we work, not only in CI. Reading `.env` is blocked separately, by the
    `permissions.deny` rules in `.claude/settings.json`.
  - **Reviews in both directions found real bugs.** Mine on #36 and #43 (the unguarded destructive
    test, then the `DIRECT_DATABASE_URL` override); Haoran's on #38 (a pg-adapter serialization
    error that only showed on real Postgres).
  - **The automated AI review worked once it had a funded key.** On #67 it found an edge case, a
    failing test proved it, and a person still reviewed and approved the fix.
- **Didn't go well:**
  - **Stacked PRs and the merge order cost a lot of coordination.** My six PRs sat on unmerged
    bases. Every squash merge broke the PR above it, approvals were dismissed on every push (#43,
    #45, #47, #49), and we needed extra notes just to agree on the order. Most of the evening of
    Dec 3 went to merging parents into children and fixing conflicts.
  - **Green unit tests were not the same as a working app.** I built every feature against mocks
    and fail-closed stores. The `NextRequest` bug only showed on the real dev server, and the
    pg-adapter error only on real Postgres. No test of my features ran against a database until
    Haoran's #60 on Dec 3.
  - **Process records came late.** My standups started on Dec 1, and on Dec 4 and Dec 5 I wrote
    none, so those days are reconstructed. I also kept too many local tracking files (checklist,
    handoffs, evidence map), and some of them went out of date while the work moved on.
  - Most of my code was written on Nov 30 and Dec 1, which put a lot of review load on Haoran at
    once.
- **What I would improve:**
  - Run one real end-to-end path (real database, preview deploy) in the first week, before
    building more features on mocks.
  - Branch from `main`, keep PRs small, and merge them daily instead of stacking.
  - Write a three-line standup at the end of every working day, and keep one evidence file that I
    update as I go.
