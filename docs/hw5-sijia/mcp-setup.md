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
- Without the variable, the connection fails. See "Connection verification" and "Troubleshooting".
- **What I actually used as the token:** the GitHub CLI's own OAuth token, `export GITHUB_PAT="$(gh auth token)"`.
  `gh auth status` shows it as `gho_****` (masked by `gh`) with the scopes `gist`, `read:org`, `repo`, `workflow`.
  That's more access than a read-only review needs, because `repo` also allows writes. A fine-grained PAT that is
  read-only on `CharlieRK/buddyup` would be the safer choice; see "Limitations".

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
session started after `export GITHUB_PAT=...`, `/mcp` shows `github-sijia` as connected and authenticated, with 44 tools, 4 resources and 2 prompts (`screenshots/05-mcp-tools.png`). The headless init event counted 36 `mcp__github-sijia__*` tools. I'm reporting both numbers as observed.

## Troubleshooting: new Terminal, no `GITHUB_PAT` (real, screenshot `04-mcp-connected.png`)

The setup above ran in a shell where `GITHUB_PAT` was already set. When I opened a **new Terminal window** to take
the screenshots, the variable wasn't there, because it isn't in my shell profile. Both GitHub servers then failed.
What happened, in order:

```
$ [ -n "$GITHUB_PAT" ] && echo "GITHUB_PAT is set" || echo "GITHUB_PAT is missing"
GITHUB_PAT is missing

$ env -u ANTHROPIC_API_KEY claude mcp list
github: https://api.githubcopilot.com/mcp/ (HTTP) - ✘ Failed to connect - HTTP 400: Error POSTing to endpoint:
        bad request: Authorization header is badly formatted
playwright: npx -y @playwright/mcp@0.0.86 --isolated - ✔ Connected
github-sijia: https://api.githubcopilot.com/mcp/ (HTTP) - ✘ Failed to connect - HTTP 400: ... badly formatted

MCP config diagnostics ⚠
[Has warnings] Project config (shared via .mcp.json)
  └ [Warning] [github] mcpServers.github: Missing environment variables: GITHUB_PAT
[Has warnings] Local config (private to you in this project)
  Location: /Users/sijiachen/.claude.json [project: /Users/sijiachen/buddyup]
  └ [Warning] [github-sijia] mcpServers.github-sijia: Missing environment variables: GITHUB_PAT

$ gh auth status
github.com
  ✓ Logged in to github.com account Sijia711 (keyring)
  - Token: gho_************************************
  - Token scopes: 'gist', 'read:org', 'repo', 'workflow'

$ export GITHUB_PAT="$(gh auth token)"
$ env -u ANTHROPIC_API_KEY claude mcp list
github: https://api.githubcopilot.com/mcp/ (HTTP) - ✔ Connected
playwright: npx -y @playwright/mcp@0.0.86 --isolated - ✔ Connected
github-sijia: https://api.githubcopilot.com/mcp/ (HTTP) - ✔ Connected
```

What I learned:

- **The HTTP 400 means "token missing", not "bad token".** With `${GITHUB_PAT}` empty, the header becomes
  `Authorization: Bearer ` and GitHub rejects its format. The `MCP config diagnostics` block below the list names the
  real cause: `Missing environment variables: GITHUB_PAT`.
- **The fix is per shell.** `export GITHUB_PAT="$(gh auth token)"` reuses the token `gh` already keeps in the macOS
  keyring, so no new token is copied or pasted anywhere, and the value never appears on screen. It lasts only for that
  Terminal window. To make it permanent you'd add the same line to `~/.zshrc` (I didn't).
- **Claude Code must start after the export.** `/mcp` in a session started from that Terminal then showed
  `github-sijia` as `✔ connected`, `✔ authenticated`, 44 tools · 4 resources · 2 prompts (`05-mcp-tools.png`).
- One of my earlier screenshot sessions (`02-skill-v2-execution.png`) was started before the fix. Its review notes
  "the github MCP servers failed to connect this session, so everything above came from gh and git". That's the
  same problem, and the skill ran fine without MCP, because v2 uses `gh`/`git`.

## Reproduction steps

1. Put a token in `GITHUB_PAT` in the shell that will start Claude Code. Either reuse the GitHub CLI's token,
   `export GITHUB_PAT="$(gh auth token)"` (what I did; needs `gh auth login` first), or use a fine-grained PAT that can
   read `CharlieRK/buddyup` (contents, pull requests, issues, checks). Don't paste it into Claude or into any repo file.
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
3. **Token scope is broader than needed.** The token I used (`gh auth token`) has `repo` and `workflow` scopes, so
   the server *could* write. Safety came from `--disallowedTools` and the prompt, not from the token. A read-only
   fine-grained PAT would make writes impossible.
4. **Auth and billing friction.** A missing `GITHUB_PAT` gives a vague `HTTP 400 … badly formatted` error. Only the diagnostics block under
   `claude mcp list` says "Missing environment variables". Separately, the shell's `ANTHROPIC_API_KEY` had no credit, and while it's set Claude Code also disables
   claude.ai connectors (`⚠ claude.ai connectors are disabled …`). Headless runs needed `env -u ANTHROPIC_API_KEY`.
5. **No CI logs.** The `actions` toolset isn't enabled, so the review could see that the `e2e` check passed but not
   whether `top-nav.spec.ts` ran or was skipped. It said so under "Not checked".
6. **Big payloads.** `get_files` (20 KB) and `get_diff` (22 KB) return whole patches. A larger PR would use a lot of
   context. Paging (`perPage`) helps for files, but not for the diff.
7. **No open PR to try writes on.** All 25 BuddyUp PRs were merged when I ran this, so the demo is a retrospective
   review. The pending-review / inline-comment flow wasn't exercised. It's also not something I'd do on a teammate's PR
   without asking.
8. **MCP doesn't replace running code.** It can't run tests or open the app. Test evidence still comes from CI
   (or, for UI, the Playwright MCP server).
