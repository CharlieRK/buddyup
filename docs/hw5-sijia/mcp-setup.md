# GitHub MCP setup (HW5, Sijia Chen)

CS6983 AI Coding · HW5 Part 2 · Project: BuddyUp. Demo log: [`logs/mcp-demo.md`](logs/mcp-demo.md)

## What I set up and why

BuddyUp already has a **shared** GitHub MCP server, `github`, in the committed `.mcp.json` (project scope, added in
#24). For HW5 I didn't want to change that shared file, so I added **my own server, `github-sijia`**, with
`claude mcp add` in **local scope**. Local scope is stored only in my `~/.claude.json`, for this project; nothing in
the repo changes. Both servers point to GitHub's hosted MCP endpoint, so no local install is needed.

| | Shared `github` (not changed) | Mine: `github-sijia` |
|---|---|---|
| Scope | Project (`.mcp.json`, committed) | Local (`~/.claude.json`, private to me) |
| URL | `https://api.githubcopilot.com/mcp/` | same |
| Auth | `Authorization: Bearer ${GITHUB_PAT}` | same |
| Toolsets (`X-MCP-Toolsets`) | `context,issues,pull_requests` | `context,repos,pull_requests,issues` (`repos` adds `get_file_contents`, so files can be read at the PR head) |

## Authentication requirements

- The server needs a GitHub personal access token in the environment variable **`GITHUB_PAT`**. The token has to be
  able to read the repository, its pull requests, issues and checks. To **post** reviews it would also need
  pull-request write access, which this demo doesn't use.
- The config stores the **literal text `${GITHUB_PAT}`**, not the token. Claude Code expands it when it connects.
  The single quotes in the command below are what keep the shell from expanding it into the config file.
- I never printed, opened or committed the token. To check that it was set I only ran
  `[ -n "$GITHUB_PAT" ] && echo set`, which printed `GITHUB_PAT: set (value not shown)`.
- Without the variable, the connection fails (shown under "Connection verification").

## Setup commands (run 2026-12-04, real output)

Starting point, from `claude mcp get github`:

```
github:
  Scope: Project config (shared via .mcp.json)
  Status: ✔ Connected
  Type: http
  URL: https://api.githubcopilot.com/mcp/
  Headers:
    Authorization: Bearer ${GITHUB_PAT}
    X-MCP-Toolsets: context,issues,pull_requests
```

Add my own server (local scope):

```bash
claude mcp add --transport http --scope local github-sijia https://api.githubcopilot.com/mcp/ \
  --header 'Authorization: Bearer ${GITHUB_PAT}' \
  --header 'X-MCP-Toolsets: context,repos,pull_requests,issues'
```

```
Added HTTP MCP server github-sijia with URL: https://api.githubcopilot.com/mcp to local config
Headers: {
  "Authorization": "[REDACTED]",
  "X-MCP-Toolsets": "context,repos,pull_requests,issues"
}
File modified: /Users/sijiachen/.claude.json [project: /Users/sijiachen/buddyup]
```

`git status` in the worktree stayed clean after this: no repo file changed.

## Connection verification

```
$ claude mcp get github-sijia
github-sijia:
  Scope: Local config (private to you in this project)
  Status: ✔ Connected
  Type: http
  URL: https://api.githubcopilot.com/mcp/
  Headers:
    Authorization: Bearer ${GITHUB_PAT}
    X-MCP-Toolsets: context,repos,pull_requests,issues

$ claude mcp list
github: https://api.githubcopilot.com/mcp/ (HTTP) - ✔ Connected
playwright: npx -y @playwright/mcp@0.0.86 --isolated - ✔ Connected
github-sijia: https://api.githubcopilot.com/mcp/ (HTTP) - ✔ Connected
```

Negative check: the same server without the token:

```
$ env -u GITHUB_PAT claude mcp get github-sijia
github-sijia:
  Scope: Local config (private to you in this project)
  Status: ✘ Failed to connect
  Issue: HTTP 400: Error POSTing to endpoint: bad request: Authorization header is badly formatted
```

In a session: the headless demo's init event lists `{"name": "github-sijia", "status": "connected", "source": "local"}`
with 36 tools. The first real call, `mcp__github-sijia__get_me`, returned `"login":"Sijia711"`. In the interactive
session, `/mcp` lists the server (screenshot to add: see the README).

## Reproduction steps

1. Create a GitHub PAT that can read `CharlieRK/buddyup` (contents, pull requests, issues, checks). Export it in your
   shell profile as `GITHUB_PAT`. Don't paste it into Claude or into any file in the repo.
2. From the repo (or one of its worktrees), run the `claude mcp add` command above.
3. Check it with `claude mcp get github-sijia` → `✔ Connected`.
4. Start a **new** Claude Code session. Servers are loaded when a session starts, so a server added during a session
   doesn't appear in that session's tools. Run `/mcp`: `github-sijia` should be connected.
5. Run the review. Either ask for it in the session, or run the exact headless command in
   [`logs/mcp-demo.md`](logs/mcp-demo.md#command), which allows only read-only `mcp__github-sijia__*` tools and
   disables `Bash`.
6. To remove it later: `claude mcp remove github-sijia -s local`.

## What MCP enables

- **GitHub as typed tools, not shell text.** `pull_request_read` gives structured JSON for the PR, commits, files with
  patches, check runs, reviews and review threads. `issue_read` returns the linked issue's acceptance criteria.
  `get_file_contents` reads any file **at the PR head SHA** without a local checkout or `git fetch`.
- **Review without a shell.** The demo ran with `Bash` disabled, and still did a complete review: state, CI, TDD order,
  AC → tests, and findings with `path:line`. That's a safer setup for a reviewer: it can't run local commands at all,
  and the write tools can be switched off one by one (`--disallowedTools`).
- **Facts the gh-based skill had to work around.** In task 1, `/review-pr` v1 read code with `Grep` on the checked-out
  branch (`main`), not the PR head. With MCP, `get_file_contents` takes a `sha`, so reading the wrong ref by accident
  is much less likely.
- **Review history in one place.** `get_reviews` showed that an earlier approval was dismissed by a rebase and a
  second approval came 1.5 minutes before the merge. That's useful context that v1/v2 of the skill never looked at.
- **A path to posting.** The same server has `pull_request_review_write` and `add_comment_to_pending_review` for
  inline comments on exact lines. I didn't use them, because posting needs the PR author's and my own explicit decision.

## Limitations encountered

1. **New servers need a new session.** `github-sijia` was added during my interactive session, so that session could
   only use the shared `github` server's tools (calls A1/A2 in the demo log). The `github-sijia` review ran in a fresh
   headless session.
2. **The local scope is keyed to the main repo path.** I ran `claude mcp add` in the worktree `buddyup-hw5-sijia`, but
   Claude Code saved it under `[project: /Users/sijiachen/buddyup]`, because worktrees share the main repo's project
   entry. It works in both places, but it's not as separate as the worktree is.
3. **Auth and billing friction.** A missing `GITHUB_PAT` gives a vague `HTTP 400 … badly formatted` error, not "token
   missing". Separately, the shell's `ANTHROPIC_API_KEY` had no credit, and while it's set Claude Code also disables
   claude.ai connectors (`⚠ claude.ai connectors are disabled …`). Headless runs needed `env -u ANTHROPIC_API_KEY`.
4. **No CI logs.** The `actions` toolset isn't enabled, so the review could see that the `e2e` check passed but not
   whether `top-nav.spec.ts` ran or was skipped. It said so under "Not checked".
5. **Big payloads.** `get_files` (20 KB) and `get_diff` (22 KB) return whole patches. A larger PR would use a lot of
   context. Paging (`perPage`) helps for files, but not for the diff.
6. **No open PR to try writes on.** All 25 BuddyUp PRs were merged when I ran this, so the demo is a retrospective
   review. The pending-review / inline-comment flow wasn't exercised. It's also not something I'd do on a teammate's PR
   without asking.
7. **MCP doesn't replace running code.** It can't run tests or open the app. Test evidence still comes from CI
   (or, for UI, the Playwright MCP server).
