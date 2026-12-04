# Parallel worktrees and writer/reviewer PRs (#25)

Evidence for issue #25. All numbers come from the GitHub API and `git log` on **2026-12-04**. They
will grow as the remaining PRs merge; rerun the commands in section 5 to refresh them.

## 1. Two features built in parallel worktrees

Haoran keeps one `git worktree` per branch, so several Claude Code sessions can work at once
without stashing or switching branches:

```bash
git worktree add -b feature/9-activity-detail ../buddyup-detail origin/feature/6-user-profile
git worktree add -b feature/8-explore-feed   ../buddyup-explore origin/feature/7-create-activity-ui
```

**What the git history shows so far.** Haoran used a separate worktree for every branch, and up to
14 existed at once, which let each feature start from its own base in the stacked PRs. In practice,
though, one session worked on one worktree at a time:
- Explore (#8, Dec 2 21:51–22:20 UTC) was finished before the activity detail page (#9) started
  (22:24–22:36).
- The store bindings (Dec 4 02:00–02:08) were finished before the landing page started
  (02:23–02:40).

So until Dec 4 the history proved the worktree setup, not two features being built **simultaneously**.

**Parallel work across the team.** Sijia built the admin dashboard (#17, `feature/16-reports-and-admin`,
Dec 1 23:21 – Dec 2 07:03 UTC) on her machine while Haoran worked on create activity (#7, Dec 2
01:56–03:17 UTC). That is parallel, but on two machines, not two worktrees.

**Parallel run on Dec 4: #12 and #30 at the same time.** Two Claude Code sub-agent sessions were
started together, one per worktree, on two independent issues. Neither session touched the other's
worktree.

```bash
git worktree add -b spike/12-realtime      ../buddyup-realtime origin/main
git worktree add -b chore/30-expo-scaffold ../buddyup-mobile   origin/main
```

| Time (UTC, Dec 4) | Worktree | Commit |
|---|---|---|
| 02:49:51 | `buddyup-realtime` | `f59c228` test: failing tests for Pusher request signing (#12) |
| 02:50:45 | `buddyup-realtime` | `5370d0b` feat: sign Pusher REST and private-channel requests (#12) |
| 02:51:15 | `buddyup-mobile` | `24b03b5` test: failing tests for the Expo app scaffold (#30) |
| 02:51:16 | `buddyup-realtime` | `9451f81` feat: dependency-free Pusher proof of concept (#12) |
| 02:51:46 | `buddyup-realtime` | `c2de486` docs: real-time provider decision (#12) |
| 02:52:20 | `buddyup-mobile` | `8a93567` feat: Expo app with theme tokens and a home screen (#30) |
| 02:52:51 | `buddyup-realtime` | `999ce34` docs: Pusher Channels in AGENTS.md (#12) |
| 02:52:57 | `buddyup-mobile` | `9e03498` ci: mobile workflow and setup docs (#30) |
| 02:54:26 | `buddyup-mobile` | `7dd25fd`, `4667c7a` refactor and docs (#30) |

The two sessions' commits interleave between 02:51:15 and 02:52:57, so both features were in
progress at the same time. Each branch keeps its own TDD order (test commit first). Reproduce
with `git log --format='%cI %h %s' origin/main..origin/spike/12-realtime` and the same command
for `origin/chore/30-expo-scaffold`.

Worktrees in Haoran's Claude Code environment (`git worktree list`, Dec 4; HW-only and scratch worktrees left out):

| Worktree | Branch | Issue / PR |
|---|---|---|
| `buddyup-db` | `chore/1-database` | #1 / #36 |
| `buddyup-seed` | `chore/20-seed` | #20 / #43 |
| `buddyup-deploy` | `chore/3-vercel-deploy` | #3 / #52 |
| `buddyup-timeline` | `docs/51-p3-timeline` | #51 / #53 |
| `buddyup-ui` | `feature/7-create-activity-ui` | #7 / #45 |
| `buddyup-explore` | `feature/8-explore-feed` | #8 / #47 |
| `buddyup-detail` | `feature/9-activity-detail` | #9 / #48 |
| `buddyup-nav` | `feature/46-top-nav` | #46 / #49 |
| `buddyup-openapi` | `feature/18-openapi-docs` | #18 / #50 |
| `buddyup-skill` | `chore/23-fix-issue-skill-v2` | #23 / #55 |
| `buddyup-landing` | `feature/54-landing` | #54 / #57 |
| `buddyup-dod` | `docs/21-dod-security` | #21 / #58 |
| `buddyup-stores` | `chore/1-store-bindings` | #1 (PR after Sijia's stack) |
| `buddyup-readme` | `docs/27-readme` | #27 (PR after #42) |
| `buddyup-realtime` | `spike/12-realtime` | #12 (parallel run) |
| `buddyup-mobile` | `chore/30-expo-scaffold` | #30 (parallel run) |

## 2. Writer/reviewer: one session writes, another reviews

Every PR is written by one partner's Claude Code session and reviewed by the other partner in a
separate session, never by its author. Most reviews also include an independent
`security-reviewer` sub-agent run (`.claude/agents/security-reviewer.md`, #24), whose findings the
reviewer checked against the code before posting.

| PR | Writer | Reviewer | Reviews, oldest first |
|---|---|---|---|
| #29 docs: P3 proposal, AGENTS.md v3, and dev environment setup | Haoran | Sijia | [approved](https://github.com/CharlieRK/buddyup/pull/29#pullrequestreview-6125779694) 12-01 |
| #35 chore(deps): upgrade Next.js to 16.4.6, clear npm audit, AGENTS.md v3.1 | Haoran | Sijia | [approved](https://github.com/CharlieRK/buddyup/pull/35#pullrequestreview-6143774320) 12-02 |
| #36 feat(db): add Prisma client with pg adapter and initial migration | Haoran | Sijia | [changes requested](https://github.com/CharlieRK/buddyup/pull/36#pullrequestreview-6143774458) 12-02; [changes requested](https://github.com/CharlieRK/buddyup/pull/36#pullrequestreview-6177921343) 12-03; [approved](https://github.com/CharlieRK/buddyup/pull/36#pullrequestreview-6178526010) 12-03 |
| #37 feat(auth): foundation, sign-up and log in with Auth.js | Sijia | Haoran | [comment](https://github.com/CharlieRK/buddyup/pull/37#pullrequestreview-6144164513) 12-02 |
| #38 feat(requests): request to join, withdraw, and host approval | Sijia | Haoran | [changes requested](https://github.com/CharlieRK/buddyup/pull/38#pullrequestreview-6144301617) 12-02; [approved](https://github.com/CharlieRK/buddyup/pull/38#pullrequestreview-6178285084) 12-03 |
| #39 feat(moderation): report activities and users, admin dashboard | Sijia | Haoran | [changes requested](https://github.com/CharlieRK/buddyup/pull/39#pullrequestreview-6144329868) 12-02; [approved](https://github.com/CharlieRK/buddyup/pull/39#pullrequestreview-6178285622) 12-03 |
| #40 ci(security): security gates, OWASP review and API body hardening | Sijia | Haoran | [comment](https://github.com/CharlieRK/buddyup/pull/40#pullrequestreview-6144385906) 12-02 |
| #41 feat(profile): profile setup, editing and public summary | Sijia | Haoran | [changes requested](https://github.com/CharlieRK/buddyup/pull/41#pullrequestreview-6144412924) 12-02; [approved](https://github.com/CharlieRK/buddyup/pull/41#pullrequestreview-6178286111) 12-03 |
| #42 chore(claude): add MCP servers and security-reviewer / test-writer sub-agents | Sijia | Haoran | [changes requested](https://github.com/CharlieRK/buddyup/pull/42#pullrequestreview-6143973771) 12-02; [comment](https://github.com/CharlieRK/buddyup/pull/42#pullrequestreview-6178284571) 12-03 |
| #43 feat(seed): add idempotent demo and E2E seed | Haoran | Sijia | [changes requested](https://github.com/CharlieRK/buddyup/pull/43#pullrequestreview-6146968894) 12-02; [comment](https://github.com/CharlieRK/buddyup/pull/43#pullrequestreview-6177921702) 12-03; [approved, dismissed by a later push](https://github.com/CharlieRK/buddyup/pull/43#pullrequestreview-6178526367) 12-03; [approved](https://github.com/CharlieRK/buddyup/pull/43#pullrequestreview-6182020963) 12-04 (not C.L.E.A.R.) |
| #44 ci: pre-commit Gitleaks, Prettier check, guarded database tests and AI review | Sijia | Haoran | [comment](https://github.com/CharlieRK/buddyup/pull/44#pullrequestreview-6178286597) 12-03 |
| #45 feat(activities): create activity API and form | Haoran | Sijia | [approved](https://github.com/CharlieRK/buddyup/pull/45#pullrequestreview-6178030358) 12-03 |
| #47 feat(activities): Explore feed with category and date filters | Haoran | Sijia | [approved](https://github.com/CharlieRK/buddyup/pull/47#pullrequestreview-6178030833) 12-03 |
| #49 feat(layout): add TopNav to the signed-in pages | Haoran | Sijia | [approved](https://github.com/CharlieRK/buddyup/pull/49#pullrequestreview-6178031288) 12-03 |
| #52 chore(deploy): prepare the build for Vercel deployments | Haoran | Sijia | [approved](https://github.com/CharlieRK/buddyup/pull/52#pullrequestreview-6177920567) 12-03 |
| #53 docs(p3): move the timeline to the Dec 16 deadline | Haoran | Sijia | [approved](https://github.com/CharlieRK/buddyup/pull/53#pullrequestreview-6177920911) 12-03 |
| #55 chore(claude): add /fix-issue skill | Haoran | Sijia | [approved](https://github.com/CharlieRK/buddyup/pull/55#pullrequestreview-6182030760) 12-04 (not C.L.E.A.R.) |
| #56 feat(claude): add PreToolUse guard, PostToolUse lint and Stop test-gate hooks | Sijia | Haoran | [approved, dismissed by a later push](https://github.com/CharlieRK/buddyup/pull/56#pullrequestreview-6181889631) 12-04 (not C.L.E.A.R.); [approved](https://github.com/CharlieRK/buddyup/pull/56#pullrequestreview-6182211340) 12-04 (not C.L.E.A.R.) |

Reviews changed the code, not only approved it. Some examples:
- **#36 / #43:** Sijia's changes requested led to the shared throwaway-database guard, a new
  migration for the missing index, and a seed allow-list keyed by host and database. Her
  re-review found that `DIRECT_DATABASE_URL` could bypass the guard, and `987c70b` fixed it.
- **#42:** Haoran's review made `/create-pr` v3 stop hard-coding the reviewer (`6a410c7`).
- **#44 / #56:** Haoran's notes led to the `check-url` fix for `DIRECT_DATABASE_URL`, the label
  filter for the AI review, the missing evidence files, a `test:hooks` CI step, and the Stop-hook
  docs (`b02e9d7`).

## 3. C.L.E.A.R. reviews and AI disclosure

Our reviews use this C.L.E.A.R. layout, with `file:line` references:

- **C, Context:** what the PR changes and where it sits in the stack.
- **L, Logic:** whether the change is correct, and what the reviewer checked.
- **E, Edge cases:** numbered findings, each marked blocking or not.
- **A, Alternatives:** other ways to fix the findings.
- **R, Recommendation:** approve or request changes, and the merge order.

- **24 of 28 reviews** use it. The other 4 are marked "not C.L.E.A.R." in the table above: 3 short
  re-approvals after a merge commit or a docs-only push, and 1 plain-format approval on #56.
- **All 22 PRs** have an AI-disclosure section in the body.

## 4. Balance between partners (±10%)

| Measure | Haoran | Sijia | Split |
|---|---|---|---|
| Reviews given | 13 | 15 | 46% / 54%, within ±10% |
| PRs opened | 14 | 8 | |
| Commits in PRs (merge commits included; #43 counted without the #36 commits it carried) | 93 | 134 | 41% / 59%, **not yet within ±10%** |

**Commits are not balanced yet.** Sijia's stack (#37–#44, #56) has more, smaller commits. Haoran's
remaining work will move the split: the store bindings, the README, CLAUDE.md (#21), the real-database
E2E in CI, and the stretch items. Section 5 is rerun before submission, and this table is updated with
the final split.

## 5. How to refresh these numbers

```bash
gh api 'repos/CharlieRK/buddyup/pulls?state=all&per_page=100' --jq '.[] | "\(.number) \(.user.login)"'
gh api 'repos/CharlieRK/buddyup/pulls/<n>/reviews' --jq '.[] | "\(.user.login) \(.state) \(.id)"'
gh api 'repos/CharlieRK/buddyup/pulls/<n>' --jq '.commits'
```
