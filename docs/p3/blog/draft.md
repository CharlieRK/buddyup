# Two students, two Claude Code sessions, one production app: building BuddyUp

*By Haoran Lyu and Sijia Chen · December 2026*

*Published on DEV: https://dev.to/charlierk/two-students-two-claude-code-sessions-one-production-app-building-buddyup-1plk*

BuddyUp is a campus-only app where Northeastern students post small activities (a pickup game, a
study session, a ramen run) and other students request to join. Hosts approve requests, every
activity shows its open spots as a row of seat dots, and admins handle reports. It's live at
https://buddyup-omega.vercel.app, built with Next.js 16, Auth.js, Prisma 7 on Neon Postgres, and
deployed on Vercel. Two of us built it in about three weeks, each working with our own Claude Code
session, and every line reached `main` through a pull request the other person reviewed.

This post is about the workflow more than the app: what we had to teach Claude Code, which
guardrails earned their keep, and where a human still had to step in.

## How we split the work

We split by feature, end to end, not by layer. Sijia owned sign-up and Auth.js, profiles, join
requests, reports and the admin dashboard, plus the CI pipeline and the hooks. Haoran owned creating
activities, Explore, the detail page, the database, seed data and deploys, plus `CLAUDE.md` and the
`/fix-issue` skill. Whoever didn't write a PR reviewed it, in a fresh Claude Code session.

We rarely worked at the same time, so we coordinated in writing. Whenever something was ready for
the other person, its author sent a short Markdown update on WeChat: what changed, what's waiting on
you, what I do next. We wrote these so they could be pasted straight into the other person's Claude
Code session as context. That habit saved us more re-explaining than any tool did. By December 6 we
had merged 28 PRs with 51 reviews, and the reviews were close to even: 23 by Haoran, 28 by Sijia.

## Teaching Claude the rules: one rulebook, imported, and allowed to change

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

## A skill is a workflow you've debugged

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

## `/create-pr`, sub-agents and the test-writer

I wrote `/create-pr` (#42) before I had a real PR to open, and I tested v1 only with a dry run. It ran
our checks, drafted the PR from the issue, and waited for my OK before pushing. It looked finished.

The first real run, on #42 itself, showed three problems. `npm test` can exit 0 with "No test files
found", and v1 would have called that a pass. A stale `.next/types` folder from another branch broke
`tsc`, and v1 blamed my code. And v1 took the last line of the `gh pr create` output as the PR URL, but
sometimes that line was a hint message. v2 (`7955013`) fixed all three.

Then Haoran reviewed #42 and found what I couldn't see from my own laptop. The skill hard-coded
`CharlieRK` as the reviewer, so on Haoran's PRs it would ask the author for a self-review. It also read two
files that existed only on my machine. v3 (`6a410c7`) takes `reviewer=<login>` or picks the other
partner. Later Haoran opened #65 with `/create-pr`, and I opened #61 with Haoran's `/fix-issue`. Using each
other's skills was the real portability test.

The two sub-agents have narrow jobs. `test-writer` writes failing tests named after the acceptance
criteria, then stops. For the admin dashboard (#17) I first wrote a fixed contract (routes, store
methods, error codes), and it wrote the red commit `47e2097`. Later it did the same for the API body
limits (`3dadd40`). I still read every test it writes: in the login work, its fixture
`sessionFor(role, id = "u1")` turned `undefined` into `"u1"`, so the "no user id" test never tested that
case (`ffaeb15`).

`security-reviewer` is read-only. Its best catch was in #38. A red commit (`e25a3d7`) asked for a
"wait" message on 429, and the next commit (`074c32b`) quietly deleted that test. CI stayed green. The
reviewer noticed, and I restored the test (`6f1033d`) before the fix (`f09c839`).

What I learned: the writing session is always happy with its own work. I want a second reader whose
only job is to doubt it.

## Hooks: guardrails Claude can't talk its way past

`AGENTS.md` always said "don't open `.env`" and "don't edit applied migrations". But a sentence in a
prompt is a request. Claude usually follows it, until the day it decides the edit is needed. So in #56 I
added three hooks in `.claude/settings.json`: plain Node scripts with 62 tests of their own, written red
before green.

- **PreToolUse** runs before Claude's file-editing tools. It blocks edits to any `.env*` file except
  `.env.example`, and to existing Prisma migrations. It does not see reads (a `permissions.deny` rule
  blocks reading `.env`) or Bash, so `echo x > .env` is still possible. Gitleaks and review still matter.
- **PostToolUse** runs ESLint on the file Claude just edited, plus `prettier --check` when the project
  has a Prettier config. It fixes nothing. It sends the errors back, and Claude fixes them.
- **Stop** runs `npm test` once if Claude edited code. If tests fail, Claude gets the output and has to
  keep working.

I recorded each hook firing in a real session (`docs/claude-hooks/`). Creating `.env.local` was refused
with the reason. A demo file with `any` and `let` came back with two ESLint errors, and Claude fixed them
without me asking. A test expecting `1 + 1` to be `3` kept Claude from finishing.

The hard part was the Stop hook. A gate that blocks until tests pass can loop forever if Claude can't
fix the failure. So after a failed run the hook clears its edit list, and a second stop with no new
edits goes through. After three blocks in a row it also lets Claude stop, with a warning. Haoran's
review pointed out the cost: that second stop doesn't mean the tests pass. I kept the loop protection
and wrote the limit into `docs/claude-hooks.md`, next to the 300-second timeout limit. The other note
in that review, that the hook tests weren't in CI, became a step in #44.

So hooks are not a security boundary. They turn the rules Claude is most likely to break into checks it
can't argue with. CI is still the last gate.

## A CI pipeline with eight stages and four security gates

CI was my part of #2 and #19, mostly in #40 and #44. The course asks for eight stages, and `ci.yml`
follows them: install, lint (ESLint, plus Prettier on changed files), typecheck, tests with a 70%
coverage gate, build, Playwright E2E on desktop and mobile, security, and the Vercel preview that Haoran
connected.

Security has several layers, because none is enough alone. Before a commit, a pre-commit hook runs
Gitleaks on staged changes. In CI, Gitleaks scans again, `npm audit` fails on high findings, and CodeQL
runs on every PR. Before review, `security-reviewer` reads the diff against `docs/security.md`, our
OWASP Top 10 notes. Haoran added security items to the Definition of Done (#58) and imported
`security.md` into `CLAUDE.md` (#62).

The AI PR review needed the most thought. It reads PR text that anyone could write, and it needs an API
key. So I split it into two jobs. The first has the key but only a read-only GitHub token, and Claude
gets no Bash, edit or web tools; it returns a C.L.E.A.R. review as JSON. The second can post the
comment, but has no secret and runs no PR code. If a PR tries prompt injection, the worst case is a bad
comment, not a leaked key.

The best example is #67, Haoran's fix for the create form keeping old values. The
[AI review](https://github.com/CharlieRK/buddyup/pull/67#issuecomment-7463897118) ran on head `2a0631d`,
found no blocking issues, but listed an unverified edge case: if the user leaves before the POST
returns, the form stays stale. Haoran turned it into a red test (`3358533`) and a fix (`0853630`). I then
reviewed the final head and approved: 18/18 tests in that file, CI green. The AI review didn't run again
on the final head. It raised the idea, a test proved it, and a person approved.

The real-database tests have two locks. `check-url` refuses anything but the local `postgres:17`
service with "test" in its name, and `check-report` fails if zero tests ran or any were skipped. On
#67's final run, 26 real-database tests passed, none skipped.

## Auth.js, profiles and join requests

Our first rulebook planned a hand-rolled JWT with `jose`. P3 asked for Auth.js or similar, so we switched
in `AGENTS.md` v3, and I built it in #37: Credentials provider, JWT session in an httpOnly cookie, bcrypt
with cost 10, and sign-up only for `@northeastern.edu`. A failed login always says "Email or password is
incorrect", and an unknown email still checks a dummy hash, so timing doesn't show which accounts exist.

My routine for each task: I wrote the contract (inputs, error codes, who can do what), Claude
implemented it, and I ran `security-reviewer` on the result. That loop shaped the key design choice. The
first review said the role was kept in the JWT for seven days, so a suspended user or a removed admin
would keep access for a week. The next round found the role was still read from the token in one place.
Now `getCurrentUser()` takes only the user id from the token and reads the account from the database on
every request.

Green tests were still not enough. All 304 tests, `tsc` and `next build` passed, but the real dev
server returned a 500 on `/api/auth/session`. Next passes its own copy of `NextRequest`, so our
`instanceof` check was false and wrapping the request again threw. I found it with `curl`, then wrote a
failing test (`d6ed1a6`) before the fix (`b4a127e`).

Profiles (#41) have a clear public boundary: other students see name, major, year and interests, never
email, role or status. A missing, suspended or malformed id gets the same 404.

Join requests (#38) run in Serializable transactions. A host can't approve when the activity is full,
and the last approval sets it to `FULL`. My unit tests used fakes. Reviewing #38, Haoran ran two
approvals for the last spot against real Postgres. Capacity stayed safe, but the adapter's conflict
error had no `P2034` code, so my retry never ran. My fakes threw exactly the error I expected. The
fix (`b08756d` → `ee07650`) checks both shapes. Mocks only test my assumptions; the real database
tests the assumptions themselves.

## Writer and reviewer: why the second session matters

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

## What went wrong: stacked PRs and squash merges

Our worst day was self-inflicted. To start early, we stacked PRs: my create-activity branch was based
on Sijia's unmerged auth branch, and my next PRs were based on that one. `main` is squash-merged.
Each time a base PR merged, its commits landed on `main` under new hashes, and every branch above it
still carried the originals, so a plain rebase meant 14–22 conflicts per PR.

The fix was `git rebase --onto origin/main <fork-point> <branch>`: replay only the PR's own commits
onto `main`, then push with `--force-with-lease`, which refuses if someone else pushed in the
meantime. Claude Code did the mechanics, and I made it show the commits it was about to replay and
wait for my OK before every force push. That rule is now a memory too. The lesson I'd keep is
simpler, though: branch from `main`, keep PRs small, merge daily.

## Where the human still mattered

- **Versions.** Our stack is newer than the model's training data: in Next.js 16, `params` is a
  Promise, and Prisma's `latest` tag on npm was an 8.0 release candidate. So the rules tell the agent
  to read the docs that ship in `node_modules` before using an API, and to keep Prisma pinned.
- **Green isn't done.** For days, our AI review job showed a green check on every PR. Its log said
  "AI review: NOT RUN": the API key had never been set. Once we added it, the job failed in 0.3
  seconds with no visible reason. A one-line `curl` from a laptop finally showed the cause: the API
  account had no credit. After that, the first real review cost eight cents. Nobody, us or the agent,
  had read past the status icon. Now I ask the agent to quote the log line that proves a step ran.
- **Facts about ourselves.** When we asked Claude to reconstruct early standups from the git history,
  its first draft included a day with no commits and a meeting that never happened. Generated project
  history needs a source for every claim, just like generated code needs a test.
- **Scope and secrets.** It never needed our `.env`: a `permissions.deny` rule blocks reading it, and a
  PreToolUse hook blocks Claude's file tools from editing it. Deciding *what* to build, what to cut
  and when to stop was always ours.

## By the numbers, and what we'd do again

As of December 6:
- 28 merged PRs and 51 reviews (37 in C.L.E.A.R. format); every PR reviewed by the other partner
- 1,702 Vitest tests plus Playwright E2E on desktop and mobile; 95% line coverage (CI gate: 70%)
- 9 required CI checks on `main`, an AI review on pull requests, and Vercel preview and production
  deploys
- 2 skills, 3 hooks, 2 MCP servers and 2 sub-agents, all checked into the repository

What we'd keep, and what we'd change:
1. **Write the rules before the code, and treat them as code.** Version them, test them, and update
   them in the same PR that makes them stale.
2. **Turn every repeated workflow into a skill, then debug it on a real run.** The first version is
   always wrong in a way you only see by using it.
3. **Enforce with hooks and CI, not with prose.** A sentence in `CLAUDE.md` is a suggestion; a hook
   that blocks the edit is a rule.
4. **Review in a fresh session, by a different person.** The writing session is confident about its
   own code. A second person with a second session isn't.
5. **Branch from `main`, merge small PRs daily, and set up every secret in week one.** Most of our
   pain came from skipping one of these.

*Repository: https://github.com/CharlieRK/buddyup · App: https://buddyup-omega.vercel.app*
