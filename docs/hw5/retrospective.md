# HW5 retrospective: the `/fix-issue` skill and Playwright MCP

Haoran Lyu · CS6983 · December 2026

<!-- ✏️ Draft written with Claude from the session logs. Replace every "✏️" note with your own words,
then delete the notes. -->

## 1. How did the custom skill change my workflow?

Before HW5, the rules for working in this repo lived in `AGENTS.md`, and every task started with me
re-typing the same order of operations into the prompt: read the issue, plan, write failing tests,
commit them, implement, verify, report. `/fix-issue <n> [scope note]` turns that into one command.
`AGENTS.md` still says *what* the rules are; the skill says *in which order* to apply them and when to
stop and ask.

What got easier, from the two real runs on issue #7:

- **Scoping a big issue.** #7 is too big for one run. A scope note ("API only", "UI only",
  "Base branch: …") split it into two reviewable pieces, and each report said "Part of #7" instead
  of claiming the whole issue was done.
- **TDD that the git history can prove.** Both runs produced separate `test` → `feat` (→ `refactor`)
  commits without me reminding Claude.
- **Not stepping on my teammate's work.** The step-5 check found that Sijia's unmerged auth branch
  already had the design tokens, fonts, `Button` and `Field` the plan was about to write again. Claude
  stopped with options instead of duplicating them, and we rebuilt #7 on top of her branch.
- **Reviewing the result.** The report maps every acceptance criterion to the test that covers it, so
  I could check coverage without reading every test file.

The most useful part was **iterating on the skill from real runs** instead of guessing. v1 looked
fine on paper, but the task 1 log showed three real failures:

- A "red" phase where all four test files crashed on import, so `Tests no tests`: nothing ever
  failed for the right reason.
- An unplanned stop between Red and Green that left the task half done for days.
- A PR offer that ignored the base branch.

v2 fixed each one, and task 2 showed the difference: **44 failed, 0 passed** in Red, Red went straight
into Green, and the PR offer named the right base branch
([`skill-changelog.md`](skill-changelog.md) has the side-by-side table).

What the skill still doesn't solve: in task 2, Claude fixed a type error mid-verification and never
reran the whole command, and it said so itself. A written rule wasn't enough to guarantee that.

> ✏️ Add one or two sentences of your own: what surprised you most when you read the task 1 log, or
> how it felt to type one command instead of a long prompt.

## 2. What did MCP make possible that wasn't before?

Without MCP, Claude only knows what the code *says* the page does. With the Playwright MCP server it
opened the real page in a browser, at 1280×800 and 390×844, and **measured** it: `scrollWidth`
against `clientWidth` for overflow, `getBoundingClientRect` for 44 px touch targets, and where each
error message actually sits relative to its input.

That found a bug that every test missed. With an empty date, the error showed under the **Time**
field (already filled with 18:00), and Date had no `aria-invalid`, so a screen-reader user got no
hint on the field that needed fixing. All 395 unit tests passed, because two of them had been written
to expect exactly that behaviour. The MCP check made the problem visible, the fix went through TDD,
and the same MCP check confirmed it on mobile (`16-mcp-mobile-before.png` vs
`17-mcp-mobile-after.png`). It also caught a Next.js Cache Components error that only shows in the
browser console.

MCP also let Claude test the whole stack the way a user would: sign up, sign in, post an activity on
a phone-sized screen, then check the database row. Running the database-gated E2E specs afterwards
turned up the same wrong expectation hiding in an E2E file that had never run.

The cost was setup, not the MCP server itself. `claude mcp add` took one line, but the page sits
behind real auth, so the demo needed a database, an auth secret and the right branch first. Most of
the friction came from there: a `-pooler` connection string, two `.env` lines glued together, and a
dev server that exits on its first start. My local Claude Code also hit its usage limit right after
`/mcp`, so the demo ran in a Claude Code cloud session that loaded the same server from the repo's
`.mcp.json`. Having the config committed in the repo is what made that switch painless.

> ✏️ Add your own view: was seeing the page through MCP more convincing than reading the code? Would
> you trust a UI change without this kind of check now?

## 3. What's next?

- **Hooks.** A Stop hook that runs `npm test && npx tsc --noEmit && npm run lint` (plus E2E for P0
  UI work) before Claude may finish a task. That turns the one gap v2 left, "verification wasn't one
  command", from a rule into something enforced.
- **Skill v3.** Add an MCP check as a step of `/fix-issue` for acceptance criteria that change UI:
  open the page at both viewports, measure overflow, targets and error placement, and attach the
  screenshots to the PR. Also move the teammate-branch check before the branch is created, since in
  task 2 it ran one step too late.
- **Sub-agents.** Use the `test-writer` sub-agent from #24 for the Red phase, so the tests are written
  from the acceptance criteria by an agent that hasn't seen the implementation, and run
  `security-reviewer` on each PR. A small "UI checker" sub-agent could own the MCP check above.
- **Leftovers found along the way**, for P3: the Cache Components error on `/activities/new`, E2E
  specs that trip the sign-up rate limit when run together, and git-ignoring `.playwright-mcp/`.

> ✏️ Add which one you'd do first and why, in your own words.
