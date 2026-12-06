# Two students, two Claude Code sessions, one production app: building BuddyUp

<!-- Pair blog post for CS6983 P3. Publish on dev.to or Medium; both authors listed.
Sections marked [Haoran] and [Sijia] are written by each of us; [Both] are agreed together.
Target length: 2,000–2,800 words in total. Remove these comments before publishing. -->

*By Haoran Lyu and Sijia Chen · December 2026*

## [Both] What we built

<!-- Sijia + Haoran: 1 short paragraph. Draft below by Haoran, edit freely. -->

BuddyUp is a campus-only app where Northeastern students post small activities (a pickup game, a
study session, a ramen run) and other students request to join. Hosts approve requests, every
activity shows its open spots as a row of seat dots, and admins handle reports. It's live at
https://buddyup-omega.vercel.app, built with Next.js 16, Auth.js, Prisma 7 on Neon Postgres, and
deployed on Vercel. Two of us built it in about three weeks, each working with our own Claude Code
session, and every line went through a pull request the other person reviewed.

This post is about the workflow more than the app: what we had to teach Claude Code, which
guardrails earned their keep, and where a human still had to step in.

## [Both] How we split the work

<!-- Sijia + Haoran: 1–2 paragraphs. Points to cover: features owned end to end; each of us
reviews the other's PRs; update files sent on WeChat and pasted into the other's Claude Code;
28 merged PRs, 51 reviews, reviews 23 / 28. -->

## [Haoran] Teaching Claude the rules: one rulebook, imported, and allowed to change

The first thing we wrote wasn't code. It was `AGENTS.md`: the stack and exact versions, the layering
(page → `/api/v1` route → service → Prisma), naming, design tokens, the TDD loop and a Definition of
Done. Our versions are newer than most of the model's training data, so the file also says things
like "read `node_modules/next/dist/docs/` before using a Next.js API" and "never upgrade Prisma to 8.x:
its `latest` tag is a release candidate".

Two things made the rulebook work in practice.

**It's versioned, and every version says why.** The changelog at the bottom of `AGENTS.md` records what
went wrong in a real run and what rule fixed it. My favourite is v2. In an earlier homework, an
agent told to "stub auth until the auth issue lands" wrote a stub that always returned a demo user,
so every route happily answered anonymous requests. The fix was one sentence: the stub must return
`null` without a session cookie, and every route test file needs a "returns 401 when not signed in"
case. Another v2 rule came from noticing that the agent had run its failing tests but never committed
them, so the git history couldn't prove TDD. Now the rule says to commit the red tests before writing
any implementation. Each rule has a story like that.

**`CLAUDE.md` is short and imports the rest.** By December, `AGENTS.md` had grown big enough that it
cost context in every session. So `CLAUDE.md` became a 54-line file that `@imports` four rule files:
`AGENTS.md`, `docs/architecture.md`, `docs/testing.md` and `docs/security.md` (the OWASP Top 10
mapped to BuddyUp). It only adds what's specific to Claude Code: commands, the Explore → Plan →
Implement → Commit loop, and which hooks, skills and agents exist. A small Vitest file,
`src/project-docs.test.ts`, keeps it honest. It checks that the imports exist, that `CLAUDE.md` stays
under 60 lines, and that text moved out of `AGENTS.md` isn't duplicated back.

The rules also have to change when the code does. Our `architecture.md` still said "stub auth until
#5 lands" weeks after Auth.js shipped, which is exactly the kind of stale instruction that leads an
agent astray. Updating it was part of closing the issue.

**Auto-memory for the small decisions.** Not everything belongs in the rulebook. When a decision comes
up mid-task, I tell Claude Code to remember it, and auto-memory saves it as a note with a *why* and a
*how to apply*. One example came from a bug: our create-activity route read its body with
`request.json()`, so it had no size cap and accepted any Content-Type, unlike every other route. Fixing
it (#63) took ten minutes. The memory it left behind ("read JSON bodies with `readJsonBody()` and a
byte cap; never `request.json()`") is what stops the next route from repeating it.

## [Haoran] A skill is a workflow you've debugged

`/fix-issue <n>` turns our repo workflow into one command:
1. read the issue, the PRD story and the mockup;
2. state a plan and stop for approval;
3. write the failing tests and commit them;
4. implement, run the full verify command, and report each acceptance criterion with the test that
   covers it.

Version 1 looked fine on paper. Its first real run showed what was missing:
- **"Red" wasn't red.** The new tests imported modules that didn't exist yet, so the suite failed with
  "Cannot find module" and *zero tests ran*. v2 creates empty stubs first, so the tests fail on their
  assertions.
- **It stopped too often.** v2 has exactly one planned stop, the plan. After that it runs to the end.
- **The plan hid surprises.** v2's plan has to list missing prerequisites from other issues, and
  whether the OpenAPI spec changes.

The v1 → v2 diff is small. Every line in it comes from something that actually went wrong.

The best moment came later. I ran `/fix-issue 15` to take a screenshot for this project. Claude read
the issue, saw the `scope:stretch` label, checked it against the timeline in `AGENTS.md`, and stopped
before planning anything: stretch work only starts after Dec 10. It also pointed out that the issue's
milestone was out of date. That's the skill doing what the rulebook says, not what I typed.

## [Haoran] Writer and reviewer: why the second session matters

Each of us wrote PRs with our own Claude Code session and reviewed the other's in a fresh one, using
the C.L.E.A.R. layout (Context, Logic, Edge cases, Alternatives, Recommendation) plus a run of our
`security-reviewer` sub-agent. I expected this to be a formality. It wasn't.

My database PR (#36) added real-database integration tests that run migrations and then delete every
row. Sijia's review asked the obvious question I hadn't: what stops this from running against the
production database? The answer became a shared guard, `assertThrowawayDatabase()`. It refuses any
`TEST_DATABASE_URL` that isn't a Postgres URL, doesn't have "test" as a whole word in the database name,
or points at the same database as `DATABASE_URL`. Her re-review then found a gap in the fix: the Prisma
CLI prefers `DIRECT_DATABASE_URL`, so a migration could still hit the real database through it. That
became commit `987c70b`. Neither of us would have caught both alone, and neither, on its own, would
the session that wrote the code.

## [Haoran] What went wrong: stacked PRs and squash merges

Our worst day was self-inflicted. To start early, we stacked PRs: my create-activity branch was based
on Sijia's unmerged auth branch, and my next PRs were based on that one. `main` is squash-merged. Each time a base PR
merged, its commits landed on `main` under new hashes, and every branch above it still carried the
originals, so a plain rebase meant 14–22 conflicts per PR.

The fix was `git rebase --onto origin/main <fork-point> <branch>`: replay only the PR's own commits
onto `main`, then push with `--force-with-lease`, which refuses if someone else pushed in the
meantime. Claude Code did the mechanics, and I made it show the commits it was about to replay and
wait for my OK before every force push. That rule is now a memory too. The lesson I'd keep is
simpler, though: branch from `main`, keep PRs small, merge daily.

## [Haoran] Where the human still mattered

- **Versions.** Our stack is newer than the model's training data: in Next.js 16, `params` is a
  Promise, and Prisma's `latest` tag on npm was an 8.0 release candidate. So the rules tell the agent
  to read the docs that ship in `node_modules` before using an API, and to keep Prisma pinned.
- **Green isn't done.** For days, our AI review job showed a green check on every PR. Its log said
  "AI review: NOT RUN": the API key had never been set. Nobody had read past the tick, us or the
  agent. Now I ask the agent to quote the log line that proves a step ran, not just the status.
- **Scope and secrets.** It never needed our `.env`, and a PreToolUse hook makes sure it can't edit
  it. Deciding *what* to build, what to cut and when to stop was always ours.

## [Sijia] Auth.js, profiles and join requests

<!-- Sijia: see guide-for-sijia.md §3.1 -->

## [Sijia] Hooks: guardrails Claude can't talk its way past

<!-- Sijia: see guide-for-sijia.md §3.2 -->

## [Sijia] A CI pipeline with eight stages and four security gates

<!-- Sijia: see guide-for-sijia.md §3.3 -->

## [Sijia] `/create-pr`, sub-agents and the test-writer

<!-- Sijia: see guide-for-sijia.md §3.4 -->

## [Both] By the numbers, and what we'd do again

<!-- Both: numbers below are from Dec 6; refresh before publishing. Then 3–5 takeaways each of us agrees on. -->

- 28 merged PRs, 51 reviews (37 in C.L.E.A.R. format), every PR reviewed by the other partner
- 1,700+ Vitest tests and Playwright E2E on desktop and mobile; 95% line coverage (CI gate: 70%)
- 9 required CI checks on `main`, plus Vercel preview and production deploys
- 2 skills, 3 hooks, 2 MCP servers, 2 sub-agents, all in the repository

*Repository: https://github.com/CharlieRK/buddyup · App: https://buddyup-omega.vercel.app*
