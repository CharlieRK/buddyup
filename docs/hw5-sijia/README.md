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
| — | Screenshots | [`screenshots/`](screenshots/) (see the list below) |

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

## Screenshots (to add by hand)

These need my own terminal and browser, so they're not in the repo yet. File names to use in `screenshots/`:

| File | What to capture | How |
|---|---|---|
| `01-skill-listed.png` | `/review-pr` in the slash-command menu with its description | `cd ~/buddyup-hw5-sijia && claude`, then type `/review` |
| `02-skill-commits.png` | v1 and v2 commits | `git log --oneline -6` in the worktree |
| `03-v1-v2-diff.png` | The v1 → v2 diff | `git diff 5e46cb3 d97221a -- .claude/skills/review-pr/SKILL.md` (or the GitHub compare view after pushing) |
| `04-task2-review.png` | The v2 review output for #47 | Interactive: `/review-pr 47` in the worktree session |
| `05-mcp-list.png` | `github-sijia ✔ Connected` | `claude mcp list` |
| `06-mcp-panel.png` | `/mcp` showing `github-sijia` and its tools | In a new Claude Code session: `/mcp` |
| `07-mcp-review.png` | MCP tool calls in a session | In that session, ask: "Using only github-sijia MCP tools, show the check runs and commits of PR #49" |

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
| Connection verified | ✅ | `claude mcp get` / `list` ✔ Connected; init event `github-sijia connected`; `get_me` → `Sijia711` |
| Authentication requirements documented | ✅ | `mcp-setup.md` "Authentication requirements" + negative check |
| Reproduction steps | ✅ | `mcp-setup.md` "Reproduction steps" |
| Complete workflow through real MCP tool calls | ✅ | `logs/mcp-demo.md`: 10 MCP calls, 0 Bash calls, full review of #49 |
| MCP clearly separated from gh CLI | ✅ | Bash disabled in the MCP run; gh/git checks labeled "not MCP" |
| What MCP enables / limitations | ✅ | `mcp-setup.md` last two sections |
| No secrets read, printed or committed | ✅ | Token stored as `${GITHUB_PAT}`; raw logs grep-checked for `ghp_`/`github_pat_`/`sk-ant` (0 hits); `.env` never opened |
| **Part 3** Retrospective (1–2 pages, 3 questions) | 🟡 draft | `retrospective.md`, for my final edit |
| README linking all evidence | ✅ | this file |
| Screenshots | ❌ to do | 7 manual screenshots listed above |
| Branch pushed / shared | ❌ to do | `git push -u origin chore/hw5-sijia-review-pr-skill` (my call) |
