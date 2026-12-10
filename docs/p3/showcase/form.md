# Showcase form: BuddyUp (draft answers)

Copy each answer into the Google Form. Items marked **TODO** are filled in once they exist.

| Field | Answer |
|---|---|
| Project name | BuddyUp |
| Team members | Haoran Lyu, Sijia Chen |
| One-line description | A campus-only app where Northeastern students post small activities and others request to join. |
| Live app URL | https://buddyup-omega.vercel.app |
| Repository URL | https://github.com/CharlieRK/buddyup |
| Thumbnail | `docs/p3/showcase/thumbnail.png` (live Explore page, signed in) |
| Blog post URL | https://dev.to/charlierk/two-students-two-claude-code-sessions-one-production-app-building-buddyup-1plk |
| Video URL (5–10 min) | **TODO:** after recording |

## Longer description (if the form asks for one)

BuddyUp helps Northeastern students find people for small, spontaneous plans: a pickup game, a study
session, a ramen run. Students sign up with their @northeastern.edu email, post an activity with a
time, place and number of spots, and others request to join. Hosts approve or decline, every
activity shows its open spots as a row of seat dots, and admins review reports and can remove
activities or suspend users. It works on desktop and mobile web.

Built with Next.js 16, React 19, Auth.js, Prisma 7 on Neon Postgres and Tailwind 4, deployed on
Vercel. Two students built it with Claude Code. The project uses a versioned rulebook imported into
`CLAUDE.md`, two custom skills (`/fix-issue`, `/create-pr`), three hooks, the GitHub and Playwright MCP
servers, and two sub-agents (`security-reviewer`, `test-writer`). Every PR is test-first and reviewed
by the other partner, and the CI pipeline has 9 required checks plus an AI PR review.

## Tech stack (if asked)

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Auth.js · Prisma 7 · PostgreSQL (Neon) · Zod ·
Vitest · Playwright · GitHub Actions · Vercel · Claude Code
