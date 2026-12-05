# HW5 retrospective: `/review-pr` and the GitHub MCP server

Sijia Chen · CS6983 AI Coding · Project: BuddyUp · 2026-12-04

## 1. How did the custom skill change my workflow? What became easier?

During Project 3 I reviewed most of my teammate's pull requests. Before HW5, every review began the same way. I
pasted a long prompt: read the PR, find the issue, check the acceptance criteria, check AGENTS.md, write a C.L.E.A.R.
review, and don't post anything. Each time I forgot a different part. `/review-pr <number>` turns that prompt into
one command that always runs the same steps.

What got easier:

- **Starting a review takes seconds.** I type the PR number and get a draft in about a minute (61 s for v1, 86 s for
  v2).
- **Safe by default.** The skill is read-only. It never posts, approves or merges. I also blocked the GitHub write
  commands on the command line. I can run it on a teammate's PR without worrying that it will act for me.
- **Same structure every time.** Every review has the same parts: facts table, AC → test table, findings with
  severity and `path:line`, and a "Not checked" list. That makes my reviews easier to compare, and easier for
  Haoran to act on.

The most useful part of the exercise was **v1 → v2**. I didn't plan v2 ahead of time. I ran v1 on PR #48 and read the
transcript. The code findings were good: I checked three of them and all were true. The process had gaps,
though. It gave "Approve" to a PR that was already merged. It never looked at CI. It didn't check the TDD commit order,
which our graders care about. It read one file from `main` instead of the PR head. One command was refused because it
used a shell variable. v2 fixed each of these, and the run on PR #47 showed it: a CI and TDD facts table, a
"retrospective" verdict, every finding with a line number, and no refused commands. All four of its findings were
correct when I checked them.

It wasn't perfect. When I ran `/review-pr 47` a second time, interactively, for a screenshot, the structure was the
same, but the findings were not: it found two new real problems and missed one from the first run, and one line
number was 3 lines off. The skill makes the *shape* of a review reliable, not every finding. v2 was also slower and
cost more ($0.88 vs. $0.61). The severity table still left room for judgment
("E2E skipped in CI" came out as Should-fix, not Blocking). And I couldn't test the stacked-PR path, because every
PR was already merged.

## 2. What did MCP integration enable that wasn't possible before?

Before, Claude reached GitHub only through `gh` and `git` in a shell. That works, but it needs a shell, and the
shell can do anything: the only limit is the permission list. It also reads code from whatever branch is checked
out, which is how v1 read `main` by mistake.

With the GitHub MCP server, GitHub becomes a set of typed tools. For the demo I added my own server
(`github-sijia`, local scope, so the shared `.mcp.json` didn't change). Then I ran a complete review of PR #49 with
`Bash` disabled. The session made 10 MCP calls and no shell calls:

- `get_me` confirmed which account was authenticated.
- `pull_request_read` returned the PR, its commits, files, check runs, reviews and review threads.
- `issue_read` returned the acceptance criteria of the issue the PR closes.
- `get_file_contents` read a file at the exact head SHA.

The two findings I checked were correct. It also found something my skill never looked at: from `get_reviews`, an
earlier approval was dismissed by a rebase, and the re-approval came 1.5 minutes before the merge.

So MCP gave me a **reviewer that has no shell**. It can only use the tools I allow, and I can switch off each write
tool by name. It also reads code at a fixed SHA, so the "wrong branch" problem from v1 goes away.

The limits were real too. When I opened a new Terminal for the screenshots, both GitHub servers failed with
`HTTP 400 … Authorization header is badly formatted`. The real cause was simply that `GITHUB_PAT` wasn't set in that
shell. `export GITHUB_PAT="$(gh auth token)"` fixed it, but the token `gh` gives has write scopes, so read-only
safety came from my tool settings, not from the token. A server added during a session only shows up in a new
session. A missing token gives a
vague `HTTP 400` error. Without the `actions` toolset there are no CI logs, so the review couldn't tell whether a
specific E2E spec had run.

## 3. What would I build next?

1. **`/review-pr` v3 on MCP.** Move the skill from `gh` + `git show` to the GitHub MCP tools, with Bash off. Define
   "has E2E" as "runs in CI". Try it on an open, stacked PR.
2. **An optional posting step behind a confirmation.** After I approve the draft, the skill would create a pending
   review with inline comments on the exact lines (`pull_request_review_write`, `add_comment_to_pending_review`). I
   would still press submit myself.
3. **A `pr-reviewer` sub-agent.** It would run the review in its own context, so the 20–50 KB diffs don't fill up my
   main session. It could also run next to our existing `security-reviewer` sub-agent.
4. **A hook.** A `PreToolUse` hook that blocks `gh pr review --approve`, `gh pr merge` and the MCP write tools unless
   I typed the request myself. Right now the skill's rules and the command-line flags do that job, and a hook
   would be harder to bypass.
5. **Playwright MCP for UI PRs.** Every review listed "mockup and accessibility not checked". The Playwright MCP
   server that Haoran set up could open the preview deploy at 1280 and 390 px and close that gap.
