# BuddyUp

[![CI](https://github.com/CharlieRK/buddyup/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/CharlieRK/buddyup/actions/workflows/ci.yml)

BuddyUp is a campus-only app for Northeastern students. Students post small activities, such as
pickup games, study sessions or food runs, and other students ask to join. The host approves
requests until the activity is full.

**Live:** https://buddyup-omega.vercel.app (deploys automatically from `main`).

**Blog post:** [Two students, two Claude Code sessions, one production app](https://dev.to/charlierk/two-students-two-claude-code-sessions-one-production-app-building-buddyup-1plk), how we built
it with Claude Code.

It works on desktop and mobile web as one responsive Next.js app. An Expo app in `mobile/` is a
stretch goal.

## Roles

| Role | What they do |
|---|---|
| Participant | Browses Explore, filters by category and date, requests to join, withdraws or leaves |
| Host | Posts an activity, approves or declines requests, sees who's in |
| Admin | Reviews reports on activities and users at `/admin`: dismiss, remove the activity, or suspend the user |

Only `@northeastern.edu` addresses can sign up, and suspended users can't log in.

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    Web["Next.js pages<br/>desktop + mobile web"]
    App["Expo app<br/>(stretch)"]
  end

  subgraph Vercel["Next.js on Vercel"]
    RSC["Server Components<br/>(reads)"]
    API["/api/v1 route handlers<br/>auth check → Zod → service"]
    Auth["Auth.js<br/>Credentials + JWT cookie"]
    Services["Services<br/>capacity, ownership, roles"]
    DB["lib/db.ts<br/>Prisma 7 + pg adapter"]
    Triage["Report triage agent<br/>Agent SDK (bonus)"]
  end

  Neon[("Neon PostgreSQL<br/>production / preview")]

  Web -- "fetch (mutations)" --> API
  Web --> RSC
  App -- "fetch + bearer token" --> API
  RSC --> Services
  API --> Auth
  API --> Services
  Services --> DB
  Services -.-> Triage
  DB --> Neon
```

- **Route handlers are thin.** They check auth, parse the body with the shared Zod schema in
  `src/lib/validation/`, call a service and return `{ data }` or `{ error }`.
- **Services hold the rules**, such as "can't approve when full". They never read `Request` or
  cookies.
- **All writes go through `/api/v1`**, never Server Actions, so the mobile app can reuse the API.
  Server Components may call services directly for reads.
- **`src/lib/db.ts` is the only place that creates the Prisma client.**
- The triage agent (dashed line) is a bonus item. It would suggest a category for each report,
  and the admin makes the final call.

The full rules are in [`AGENTS.md`](AGENTS.md) §2. The product spec is [`docs/PRD.md`](docs/PRD.md):
stories §4, data model §8 and API §9.

## Tech stack

Node 24 · Next.js 16 (App Router, Turbopack) · React 19 · TypeScript (strict) · Tailwind 4 ·
PostgreSQL on Neon · Prisma 7 · Zod 4 · Auth.js + bcryptjs · Vitest + Testing Library · Playwright ·
Vercel.

## Run it locally

Full guide: [`docs/setup.md`](docs/setup.md).

1. Install Node 24 (see `.nvmrc`), then the dependencies. `postinstall` generates the Prisma
   client.
   ```bash
   npm ci
   ```
2. Create `.env` from the example and fill it in with values your partner shares privately.
   ```bash
   cp .env.example .env
   ```
   | Variable | What it is |
   |---|---|
   | `DATABASE_URL` | Neon connection string; locally, the `dev` branch |
   | `DIRECT_DATABASE_URL` | Optional: Neon direct host (no `-pooler`) for migrations |
   | `AUTH_SECRET` | Auth.js secret: `npx auth secret` or `openssl rand -base64 32` |
3. Apply the migrations, then start the app at http://localhost:3000.
   ```bash
   npm run db:migrate
   ```
   ```bash
   npm run dev
   ```
4. Run the checks. Every PR must pass the first command. The second one runs Playwright on
   desktop and on a Pixel 7 viewport.
   ```bash
   npm test && npx tsc --noEmit && npm run lint
   ```
   ```bash
   npm run test:e2e
   ```

Never commit `.env` or paste its contents into an issue, PR or AI chat.

## Demo data (development databases only)

`npm run db:seed` fills the database from `DATABASE_URL` with demo data: 1 admin, 9 students, 10
activities across every category, join requests, chat messages and reports. It is safe to run again:
seed rows are reset to their seeded state, and data created by other accounts is left alone. It
refuses to run without `SEED_PASSWORD` (or `E2E_PASSWORD`), when `VERCEL_ENV` or `NODE_ENV` is
`production`, and against any database that isn't clearly for development: it runs only on a local
server (`localhost`), on a database whose name has dev, preview, local or test as a word, or on the
one you name in `SEED_DATABASE` (see `docs/setup.md`). Don't seed the shared Neon `preview` branch or
production: every preview URL would get an admin account with the team password.

All demo accounts share the password you put in `SEED_PASSWORD`. It is never stored in the
repository. Don't use a password you use anywhere else.

| Account | Role / state | Use it to |
|---|---|---|
| `admin@northeastern.edu` | admin | open `/admin`, resolve the two open reports |
| `student@northeastern.edu` | student | join activities, edit a profile, see the 403 on `/admin` |
| `maya.chen@northeastern.edu` (id `seed-host`) | student, hosts 2 activities | manage pending requests on "CS 3000 problem set study group" |
| `reported@northeastern.edu` | student, has an open user report | get suspended by the admin |
| `suspended@northeastern.edu` | suspended | see the "account is suspended" login message |

Other students: `priya.patel@`, `leo.martinez@`, `jordan.kim@`, `amara.okafor@` and
`ethan.nguyen@northeastern.edu`. The activity `/activities/seeded-activity` (pickup basketball) is
open with spots left; "Ramen run in Chinatown" is full; "Organic chem midterm review" is cancelled.

## Deployment

Each environment uses its own Neon branch:
- **Production** deploys from `main` and uses the `production` branch.
- **Previews:** every pull request gets one, using the `preview` branch. The Vercel bot posts the
  link on the PR.

The build runs `prisma migrate deploy && next build`. The variables for each environment are
listed in [`docs/setup.md`](docs/setup.md) §9.

## How we work

- One GitHub issue per change. Its acceptance criteria are the definition of done.
- One branch per issue (`feature/<n>-<desc>`), never commits to `main`.
- Test first. The failing tests are committed before the implementation (`test:` → `feat:` →
  `refactor:`).
- Squash-merge after a review from the partner.

## How we used Claude Code

| Piece | Where | What it does |
|---|---|---|
| Project rules | `AGENTS.md`, `CLAUDE.md` | Stack, architecture, TDD, design tokens and security rules. Loaded every session |
| `/fix-issue <n>` | `.claude/skills/fix-issue/` | Issue → plan → red tests → implementation → verification → report. v2 fixes what went wrong in the first real run |
| `/create-pr` | `.claude/skills/create-pr/` | PR title from the main commit, `Closes #<n>`, the acceptance-criteria checklist and an AI-disclosure section |
| Sub-agents | `.claude/agents/` | `test-writer` writes the failing tests for an issue. `security-reviewer` reviews a diff against the OWASP rules |
| MCP | `.mcp.json` | `github` for issues and PRs, `playwright` to drive a browser for UI checks (#24) |
| Hooks | `.claude/settings.json`, `.claude/hooks/` | Block edits to `.env` and applied migrations; run ESLint and a Prettier check on each edited file; run the tests before Claude stops (#22) |

Every PR has an AI-disclosure section.

## Team

Haoran ([@CharlieRK](https://github.com/CharlieRK)) and Sijia ([@Sijia711](https://github.com/Sijia711)).
CS6983 AI Coding, Fall 2026, Project 3.
