# HW5: Custom skill and MCP integration

Haoran Lyu · CS6983 AI Coding · Project: [BuddyUp](https://github.com/CharlieRK/buddyup)

This page maps every HW5 requirement to its evidence. Everything lives on the branch
[`chore/23-fix-issue-skill`](https://github.com/CharlieRK/buddyup/tree/chore/23-fix-issue-skill)
(issue [#23](https://github.com/CharlieRK/buddyup/issues/23)). The feature work the skill produced
is on the branches listed under "Real tasks".

| Part | Deliverable | Where |
|---|---|---|
| 1. Custom skill (50%) | `/fix-issue` skill, v1 and v2 | [`.claude/skills/fix-issue/SKILL.md`](../../.claude/skills/fix-issue/SKILL.md) (v2), [`skill-v1.md`](skill-v1.md) (v1) |
| | v1 → v2 evidence | [`skill-changelog.md`](skill-changelog.md), commits `ac92807` (v1) → `e987832` (v2) |
| | 2 real tasks, logs and screenshots | [`logs/task1-v1.md`](logs/task1-v1.md), [`logs/task2-v2.md`](logs/task2-v2.md), screenshots `01`–`12` |
| 2. MCP integration (35%) | Playwright MCP config | [`.mcp.json`](../../.mcp.json) and `claude mcp add` (screenshots `13`, `14`) |
| | Complete task using MCP | [`logs/mcp-demo.md`](logs/mcp-demo.md), screenshots `15`–`17` |
| | Setup documentation | [`mcp-setup.md`](mcp-setup.md) |
| 3. Retrospective (15%) | Reflection | [`retrospective.md`](retrospective.md) |

## Part 1: the `/fix-issue` skill

**What it does.** `/fix-issue <issue> [scope note]` runs one GitHub issue end to end, following the
repo's rulebook (`AGENTS.md`): read the issue → explore → check the three surfaces (desktop web,
mobile web, app) → plan and wait for approval → branch → red tests (committed) → green → verify →
report each acceptance criterion with its covering test. The frontmatter has `name`, `description`,
`argument-hint`, and `disable-model-invocation: true`, so it only runs when called as a slash command.

**Real tasks.** Both are parts of issue [#7](https://github.com/CharlieRK/buddyup/issues/7)
(create activity, US-04), a P0 feature BuddyUp needs:

| Task | Skill | Scope | Branch and commits |
|---|---|---|---|
| 1 | v1 | API: Zod schema, service, `POST /api/v1/activities` | [`feature/7-create-activity-api`](https://github.com/CharlieRK/buddyup/commits/feature/7-create-activity-api): `d5a8de8` test → `b0ef5b8` feat → `d221959` refactor |
| 2 | v2 | UI: form, live preview card, chips, stepper, page | [`feature/7-create-activity-ui`](https://github.com/CharlieRK/buddyup/commits/feature/7-create-activity-ui): `abe2bc7` test → `1c68ae6` test setup → `ff0ba8c` feat → `b966d71` test typing |

Task 2's base is my teammate's auth branch (#4/#5): the skill's teammate check found her unmerged
design tokens, `Button` and `Field`, so #7 was rebuilt on top of her work instead of duplicating it
(`skill-changelog.md` explains why that stop was correct).

**v1 → v2.** Every change comes from the task 1 log, with line numbers, and was checked in task 2:

| Problem in v1 (task 1) | Result in v2 (task 2) |
|---|---|
| Red phase: all files crashed on import, `Tests no tests` | Red: 44 failed, 0 passed (`10-task2-red-b.png`) |
| Unplanned stop between Red and Green | Red went straight into Green |
| Surface check: 5 AC × 3 surfaces of "not in this run" | Rows only for UI AC, with real desktop/mobile differences |
| OpenAPI not mentioned by the skill | In the plan and the report |
| PR offered against the wrong base | PR targets the stacked base branch |

**Screenshots** (`screenshots/`):

| # | Shows |
|---|---|
| `01`, `02` | v1 listed as a slash command; v1 commit and frontmatter |
| `03` | Run without an issue number: the skill stops and asks |
| `04` | Task 1: surface check and plan |
| `05`, `06`, `07` | Task 1: red (no tests ran), green, report |
| `08` | v1 → v2 diff on GitHub |
| `09` | Task 2: v2 plan, and the two conflict stops |
| `10`, `11`, `12` | Task 2: red (44 failed, 0 passed), green (395 passed, E2E), report |

## Part 2: Playwright MCP

**Configuration.** The Playwright MCP server (`@playwright/mcp@0.0.86 --isolated`, pinned) is in the
committed [`.mcp.json`](../../.mcp.json) and was also added with
`claude mcp add --scope user playwright -- npx -y @playwright/mcp@0.0.86 --isolated`
(`13-mcp-add.png`), then shown connected in `/mcp` (`14-mcp-connected.png`).

**Demo** ([`logs/mcp-demo.md`](logs/mcp-demo.md)). Claude used the server to open BuddyUp at
1280×800 and 390×844, sign up and sign in, and measure `/activities/new` in the live page
(overflow, 44 px touch targets, error placement). It found that an empty date put its error under
the Time field, with no `aria-invalid` on Date (`16-mcp-mobile-before.png`). The bug was fixed
test-first (`d737c83` → `23061bd` → `14fbe66` on `feature/7-create-activity-ui`), checked again with
the same MCP measurements (`17-mcp-mobile-after.png`), and a real activity was posted from a phone
viewport and found in the database.

**Note on where it ran:** my local Claude Code hit its usage limit right after the `/mcp`
screenshot, so the demo ran in a Claude Code cloud session on the same repo, which loaded the same
server from `.mcp.json`. The log records that session's actual tool calls and results.

**Reproduce it:** [`mcp-setup.md`](mcp-setup.md).

## Part 3: retrospective

[`retrospective.md`](retrospective.md): how the skill changed the workflow, what MCP made possible,
and what's next (hooks, skill v3 with an MCP step, sub-agents).
