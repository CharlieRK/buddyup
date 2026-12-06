# CLAUDE.md

Guidance for Claude Code in this repository. The rules live in the imported files below; this file
only adds the Claude Code workflow.

@AGENTS.md
@docs/architecture.md
@docs/testing.md
@docs/security.md

`AGENTS.md` is the rulebook (stack, naming, design, workflow, Definition of Done). Its sections 2
and 4 are split into `docs/architecture.md` and `docs/testing.md` under the same numbers, and
`docs/security.md` maps the OWASP Top 10 to BuddyUp. If two of these files disagree, `AGENTS.md`
wins: point out the conflict and ask. `docs/PRD.md` (stories §4, data model §8, API §9) and
`docs/setup.md` are **not** imported, to save context: read the section you need.

## Current state

The web MVP is on `main` and deployed to Vercel: Auth.js sign-up and log-in (`@northeastern.edu`),
profiles, create activity, Explore, activity detail, join requests and approvals, reports and the
admin dashboard, and the OpenAPI docs at `/api-docs`. Prisma talks to Neon through
`@prisma/adapter-pg`. Stretch work (live updates, chat, edit/cancel, the Expo app in `mobile/`)
is not started on `main`; check the issue's `scope:` label before picking one up.

## Commands

```bash
npm run dev                                    # http://localhost:3000
npx vitest run path/to/file.test.ts            # one file; -t "US-04 AC3" for one test
npm run test:e2e                               # Playwright, desktop + mobile
npm run db:generate && npm run db:migrate      # Prisma client, then a dev migration
npx next typegen                               # when a PageProps<...> helper fails
npm test && npx tsc --noEmit && npm run lint   # final check, as one command
```

## Workflow: Explore → Plan → Implement → Commit

1. **Explore** (read only): the issue (`/fix-issue <n>` does this end to end), the PRD story, the
   mockup, and the code. No issue → ask.
2. **Plan**: acceptance criteria, files, tests. Wait for approval on non-trivial work.
3. **Implement** test-first, with red, green and refactor as separate commits (`docs/testing.md` §4.1).
4. **Report** each acceptance criterion with its test; open the PR with `/create-pr`.

## Claude Code tooling

- **Hooks** (`.claude/settings.json`, details in `docs/claude-hooks.md`): PreToolUse blocks edits to
  `.env` and applied migrations; PostToolUse checks the edited file with ESLint and Prettier; Stop runs
  `npm test` once if code was edited and won't finish while it fails.
- **Skills**: `/fix-issue <n>` and `/create-pr` in `.claude/skills/`.
- **Sub-agents**: `security-reviewer` (before opening or approving a PR) and `test-writer` (red
  phase only) in `.claude/agents/`.
- **MCP** (`.mcp.json`): GitHub for issues and PRs, Playwright for checking pages in a browser.
- **Memory**: record decisions found during work with `#` or `/memory`, not in chat.
- **Context**: `/clear` between issues, `/compact <focus>` mid-task, `claude --continue` to resume.
