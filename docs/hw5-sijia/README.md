# HW5: Custom skill + MCP integration (Sijia Chen)

CS6983 AI Coding · Individual assignment · Project: [BuddyUp](https://github.com/CharlieRK/buddyup)
Branch: `chore/hw5-sijia-review-pr-skill` (from `main@85bac92`). This is separate from Haoran's HW5
(`docs/hw5/` on `chore/23-fix-issue-skill`), which this branch doesn't touch.

| Part | Deliverable | Evidence |
|---|---|---|
| 1. Custom skill (50%) | `/review-pr` skill, v2 (current) | [`.claude/skills/review-pr/SKILL.md`](../../.claude/skills/review-pr/SKILL.md) |
| | v1 (frozen copy) | [`skill-v1.md`](skill-v1.md) |
| | Separate commits | v1 `5e46cb3` → v2 `d97221a` |
| | Changelog | [`skill-changelog.md`](skill-changelog.md), and the "Changelog" section in `SKILL.md` |
| | Task 1 (v1, PR #48) | [`logs/task1-v1.md`](logs/task1-v1.md), raw [`logs/raw/task1-v1.jsonl`](logs/raw/task1-v1.jsonl) |
| | Task 2 (v2, PR #47) + v1/v2 comparison | [`logs/task2-v2.md`](logs/task2-v2.md), raw [`logs/raw/task2-v2.jsonl`](logs/raw/task2-v2.jsonl) |
| 2. MCP (35%) | GitHub MCP setup, auth, verification, reproduction, what it enables, limitations | [`mcp-setup.md`](mcp-setup.md) |
| | Complete PR review through MCP tools (PR #49, Bash disabled) | [`logs/mcp-demo.md`](logs/mcp-demo.md), raw [`logs/raw/mcp-demo.jsonl`](logs/raw/mcp-demo.jsonl) |
| 3. Retrospective (15%) | Draft for my final edit | [`retrospective.md`](retrospective.md) |
| | Interactive runs shown in screenshots 02 and 06 | [`logs/interactive-runs.md`](logs/interactive-runs.md) |
| — | Screenshots (6) | [`screenshots/`](screenshots/), described below |
| — | PDF report | [`HW5-BuddyUp-Sijia-Chen.pdf`](HW5-BuddyUp-Sijia-Chen.pdf) |

## The skill in one paragraph

`/review-pr <number>` reviews one BuddyUp pull request **read-only**. v2:

1. Checks the PR state (pre-merge, draft or retrospective), its base and stack, its mergeability, CI and TDD commit order.
2. Reads the linked issue's acceptance criteria and the diff **at the PR head SHA**.
3. Checks the change against `AGENTS.md`.
4. Writes a C.L.E.A.R. draft whose findings each have a severity (Blocking / Should-fix / Nit / Pre-existing) and a
   `path:line`. The verdict follows a fixed severity table.

It never posts, approves or merges. The frontmatter has `name`, `description`, `argument-hint`,
`disable-model-invocation: true` and a read-only `allowed-tools` list.

## How the runs were done (and how I know they're real)

- Each skill run was a real slash-command call. I ran `claude -p "/review-pr <n>"` headless from the worktree, so
  Claude Code loaded `.claude/skills/review-pr/SKILL.md`. Each run's init event lists `review-pr` under
  `slash_commands`.
- The unedited stream-json transcripts are committed under `logs/raw/`. The Markdown logs are rendered from them by a
  script; long tool results are cut to 1,200 characters, with the cut marked.
- GitHub write tools were blocked twice: by the skill's rules and by `--disallowedTools` on the command line. Nothing
  was posted to any PR.
- After each run I checked the review's findings myself, with `git show` at the PR head. Every finding I checked
  was correct. The results are in each log.
- **Why merged PRs:** the repo had no open PR on 2026-12-04 (all 25 were merged). I reviewed three different PRs by
  Haoran: #48, #47 and #49.
- **One failed attempt is kept:** the first task 1 run failed with `Credit balance is too low`, because the shell's API key
  has no credit. Transcript: [`logs/raw/task1-v1-attempt0-billing.jsonl`](logs/raw/task1-v1-attempt0-billing.jsonl).
  The later runs used `env -u ANTHROPIC_API_KEY`, which makes the child process use my Claude login.

## Screenshots

All six were taken by me in my own terminal on 2026-12-04 (PST). For the two that show new runs, the session's real
tool calls are listed in [`logs/interactive-runs.md`](logs/interactive-runs.md).

| File | Shows |
|---|---|
| [`01-skill-listed.png`](screenshots/01-skill-listed.png) | Claude Code v2.1.337 in `~/buddyup-hw5-sijia`: typing `/review` lists **`/review-pr`** with its v2 description, next to the existing `/create-pr` |
| [`02-skill-v2-execution.png`](screenshots/02-skill-v2-execution.png) | End of an interactive **`/review-pr 47`** run (v2): AC → test table, C.L.E.A.R. sections, 5 findings with severity and `path:line`, "Pre-existing", "Not checked", "Nothing was posted to GitHub" (1m 26s) |
| [`03-skill-v1-v2-diff.png`](screenshots/03-skill-v1-v2-diff.png) | `git diff 5e46cb3 d97221a -- .claude/skills/review-pr/SKILL.md`: the new description and `allowed-tools`, `v1 → v2`, the new "Shell rules" section |
| [`04-mcp-connected.png`](screenshots/04-mcp-connected.png) | Troubleshooting in a new Terminal: `GITHUB_PAT is missing` → both GitHub servers `✘ Failed to connect` (HTTP 400) plus "Missing environment variables: GITHUB_PAT" → `gh auth status` (token masked by gh) → `export GITHUB_PAT="$(gh auth token)"` → `github` and `github-sijia` **✔ Connected** |
| [`05-mcp-tools.png`](screenshots/05-mcp-tools.png) | `/mcp` → `github-sijia`: connected, authenticated, config in `~/.claude.json [project: /Users/sijiachen/buddyup]`, 44 tools · 4 resources · 2 prompts |
| [`06-mcp-execution.png`](screenshots/06-mcp-execution.png) | End of an interactive **MCP-only review of #49**: reviews and TDD history from MCP, 8 findings with `path:line`, "What's done well", summary (57s). That session made 9 `mcp__github-sijia__*`/`ToolSearch` calls and 0 Bash calls |

## Rubric checklist

| Requirement | Status | Evidence |
|---|---|---|
| **Part 1** Skill in `.claude/skills/<name>/SKILL.md` | ✅ | `.claude/skills/review-pr/SKILL.md` |
| Frontmatter metadata (name, description, arguments, invocation) | ✅ | `name`, `description`, `argument-hint`, `disable-model-invocation`, `allowed-tools` |
| Clear instructions, constraints, expected behavior | ✅ | "Steps", "Constraints", "Expected behavior" sections in v1 and v2 |
| No naming conflict with existing skills | ✅ | Existing skills are `create-pr` and `fix-issue`; `review-pr` is new |
| v1 saved and committed on its own | ✅ | `skill-v1.md`, commit `5e46cb3` |
| v1 run on a real task, log saved | ✅ | PR #48, `logs/task1-v1.md` + raw JSON |
| v2 designed from v1's real problems | ✅ | P1–P7 in task 1 log → changelog table |
| Changelog of what changed and why | ✅ | `SKILL.md` "Changelog", `skill-changelog.md` |
| v2 committed on its own | ✅ | commit `d97221a` |
| v2 run on a different real task, log saved | ✅ | PR #47, `logs/task2-v2.md` + raw JSON |
| v1 vs v2 comparison, with limitations | ✅ | `logs/task2-v2.md` "v1 vs v2" and "Limitations" |
| Read-only: nothing posted, approved or merged | ✅ | `--disallowedTools`; `permission_denials` in raw logs; no GitHub writes |
| **Part 2** MCP server configured with `claude mcp add` | ✅ | `mcp-setup.md` "Setup commands" (`github-sijia`, local scope) |
| Shared config not overwritten | ✅ | `.mcp.json` unchanged; local scope only |
| Connection verified | ✅ | `claude mcp get` / `list` ✔ Connected; init event `github-sijia connected`; `get_me` → `Sijia711`; screenshots 04, 05 |
| Troubleshooting documented | ✅ | `mcp-setup.md` "Troubleshooting" (missing `GITHUB_PAT` → `gh auth token`), screenshot 04 |
| Authentication requirements documented | ✅ | `mcp-setup.md` "Authentication requirements" + negative check |
| Reproduction steps | ✅ | `mcp-setup.md` "Reproduction steps" |
| Complete workflow through real MCP tool calls | ✅ | `logs/mcp-demo.md`: 10 MCP calls, 0 Bash calls, full review of #49; repeated interactively (screenshot 06) |
| MCP clearly separated from gh CLI | ✅ | Bash disabled in the MCP run; gh/git checks labeled "not MCP" |
| What MCP enables / limitations | ✅ | `mcp-setup.md` last two sections |
| No secrets read, printed or committed | ✅ | Token stored as `${GITHUB_PAT}`; every committed file scanned for GitHub/Anthropic/AWS tokens, Bearer values, private keys and DB URLs (0 hits); only `POSTGRES_PASSWORD: ci_test` (public CI throwaway from `ci.yml`); interactive raw sessions not committed (they contain a personal email); `.env` never opened |
| **Part 3** Retrospective (1–2 pages, 3 questions) | ✅ | `retrospective.md` (also in the PDF) |
| README linking all evidence | ✅ | this file |
| Screenshots | ✅ | 6 screenshots, each described above; runs behind 02/06 in `logs/interactive-runs.md` |
| PDF report | ✅ | `HW5-BuddyUp-Sijia-Chen.pdf` |
| Branch pushed (not merged) | ✅ | `origin/chore/hw5-sijia-review-pr-skill` |
