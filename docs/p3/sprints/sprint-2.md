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

<!-- Sijia: link your update files under standups/ (YYYY-MM-DD-sijia-*.md) or add at least 3 short
entries here (date, done, next, blockers). Your handoff file with the 14 questions and your T10 / T11
notes (docs/p3/notes-t10.md, notes-t11.md) can count if they were sent as updates. -->

## Outcome (as of Dec 6)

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
- **Still open:** #65 (evidence for #21, #23, #24) is waiting for review; the deliverables (#28).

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

<!-- Sijia: what went well, what didn't, what you'd change. -->
