# Development environment setup

How to get BuddyUp running on your own computer (Windows or macOS). Both partners develop
locally, push feature branches to GitHub, and merge through pull requests.

## 1. Install the tools

| Tool | Why | Windows | macOS |
|---|---|---|---|
| Git | Version control | `winget install Git.Git` (includes Git Bash, which Claude Code uses) | `xcode-select --install` or `brew install git` |
| fnm + Node.js 24 | Runtime (version pinned in `.nvmrc`) | `winget install Schniz.fnm` | `brew install fnm` |
| VS Code | Editor | `winget install Microsoft.VisualStudioCode` | `brew install --cask visual-studio-code` |
| Claude Code | AI coding (P3 graded) | PowerShell: `irm https://claude.ai/install.ps1 \| iex` | `curl -fsSL https://claude.ai/install.sh \| bash` |
| Expo Go (phone, only for the stretch-goal app) | Run the mobile app on a real phone | App Store / Google Play | App Store / Google Play |
| Simulator (optional) | Run the mobile app without a phone | Android Studio emulator | Xcode iOS Simulator (Mac only) and/or Android Studio |

After installing fnm, set up your shell once (see `fnm --help` → `env`), then in the repo run:

```bash
fnm install
fnm use
node -v   # should print v24.x
```

Recommended VS Code extensions: ESLint, Tailwind CSS IntelliSense, Prisma, Playwright Test.

## 2. Get the code

```bash
git clone https://github.com/CharlieRK/buddyup.git
cd buddyup
npm install
npx playwright install   # browsers for E2E tests, once per machine
```

`.gitattributes` keeps line endings as LF on every OS, so Windows and macOS diffs match.

## 3. Environment variables

```bash
cp .env.example .env
```

Fill in `.env` with values shared privately by your partner (never through GitHub or a public
channel). Don't paste `.env` contents into Claude Code.

### Database (issue #1)

We use three databases. They all use the same migrations:

| Database | Where | Used by |
|---|---|---|
| Production | Neon project `Charlie-buddyup`, branch `production` | Vercel Production (see §9 "Deployment" once #3 is in) |
| Dev | Neon branch `dev` (or a local Postgres) | your `.env` `DATABASE_URL`, `npm run dev`, E2E |
| Test | Neon branch `test` (a database named e.g. `buddyup_test`, not the default `neondb`) or a local Postgres database | `TEST_DATABASE_URL`, real-database tests only |

After pulling new migrations, apply them to your dev database:

```bash
npm run db:migrate
```

Fill it with demo data (#20). Set `SEED_PASSWORD` in `.env` first (at least 8 characters). The seed
creates an admin with a shared password, so it only runs against a local server, a database whose
name has dev, preview, local or test as a word (e.g. `buddyup_dev`), or the database you name
explicitly. A local server always counts as safe, so an SSH tunnel that forwards a remote database
to `localhost` is allowed too: don't seed through one. A Neon branch is
called `neondb` by default, so for your dev branch set `SEED_DATABASE` to its direct host and
database name, e.g. `ep-xxxx.us-east-2.aws.neon.tech/neondb` (no `-pooler`; it still matches a
pooled `DATABASE_URL`). Only use it for the `dev` branch: never `production`, and not the shared
`preview` branch either, because every PR preview would then have an admin with the team password.
Then:

```bash
npm run db:seed
```

The demo accounts are listed in `README.md` ("Demo data"). The seed is safe to run again, and it is
how you reset the demo accounts after an E2E run. For the database E2E scenarios, set
`E2E_DATABASE=1` and `E2E_PASSWORD` (the same value as the seed password).

To change the schema, edit `prisma/schema.prisma` and run
`npm run db:migrate -- --name <what-changed>`. Never edit a migration that is already on `main`.

**Neon connection strings.** Neon gives each branch two hosts. Use the **pooled** one (its host
name contains `-pooler`) for the running app, i.e. `DATABASE_URL` in Vercel and in `.env`: every
Vercel instance opens its own small connection pool, and Neon's pooler keeps the total under the
connection limit. Run migrations (`npm run db:migrate`, `prisma migrate deploy`) with the
**direct** host (the same string without `-pooler`), because migrations need a session the pooler
doesn't keep.

The real-database tests (`src/**/*.integration.test.ts`) apply the migrations themselves and run
only when `TEST_DATABASE_URL` is set. They delete every row, so use a throwaway database. They
refuse to start unless the database name contains `test` as a word (e.g. `buddyup_test`, not
`latest`) and it isn't the same database as `DATABASE_URL` or `DIRECT_DATABASE_URL` (a Neon pooled
and direct host of one database count as the same):

```bash
TEST_DATABASE_URL="postgresql://..." npm test        # macOS / Linux
```

```powershell
$env:TEST_DATABASE_URL="postgresql://..."; npm test  # Windows PowerShell
```

The app only talks to the database through `db` from `src/lib/db.ts`. Without `DATABASE_URL`
the app still starts and builds, but the first database call fails with a clear error.

## 4. Check that everything works

```bash
npm run dev          # http://localhost:3000
npm test && npx tsc --noEmit && npm run lint
npm run typecheck    # what CI runs: next typegen + prisma generate + tsc --noEmit
npm run test:coverage # same tests with the 70% line threshold CI enforces
npm run test:e2e     # desktop and mobile web (Pixel 7 viewport)
```

**Real-database tests** (`*.integration.test.ts`, after #36) migrate and wipe the database they get.
Run them only with `npm run test:integration`, which runs one file at a time, and only with
`TEST_DATABASE_URL` pointing at a throwaway local database whose name contains `test`, never at Neon `dev`
or production. With `TEST_DATABASE_URL` set, plain `npm test` would run those files in parallel against one
database. CI does this in the `test` job with its own `postgres:17` service (`docs/security.md` §5).

To try **mobile web** on a real phone: run `npm run dev -- -H 0.0.0.0`, then open
`http://<your computer's LAN IP>:3000` on a phone on the same Wi-Fi.

## 5. Mobile app (stretch goal; after the Expo scaffold issue lands)

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with Expo Go. Campus Wi-Fi often blocks phone-to-laptop connections; if the app
can't connect, use `npx expo start --tunnel`. Point the app at your local API with
`EXPO_PUBLIC_API_URL` in `mobile/.env` (use your LAN IP, not `localhost`, on a real phone).

## 6. Claude Code

```bash
claude   # run inside the repo folder
```

Sign in once. Claude Code reads `CLAUDE.md` / `AGENTS.md` from the repo. Hooks, skills, and MCP
servers are added by issues #21–#24; after pulling them, restart Claude Code.

## 7. MCP servers (GitHub and Playwright)

`.mcp.json` (committed, project scope) configures two servers for Claude Code:

| Server | Use | Needs |
|---|---|---|
| `github` | Read and update issues and pull requests from a Claude Code session | `GITHUB_PAT` environment variable |
| `playwright` | Drive a browser (pinned `@playwright/mcp@0.0.86`, isolated profile) to check pages at desktop and mobile sizes | Node; downloads the package and a browser on first use |

GitHub token (never commit it, never paste it into Claude Code or a channel):

1. GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate.
2. Repository access: only `CharlieRK/buddyup`. Permissions: Issues (read and write), Pull requests
   (read and write), Contents (read). Metadata (read) is added automatically.
   If you can't select `CharlieRK/buddyup` (fine-grained tokens may not reach another user's repository),
   stop and ask your partner before using a broader token.
3. Store it as an environment variable, then open a new terminal:
   - macOS / Linux: add `export GITHUB_PAT="<token>"` to `~/.zshrc` (or your shell profile).
   - Windows (PowerShell 7.1+): run the line below and paste the token at the masked prompt. Don't type
     the token into the command itself: PowerShell saves typed commands to its history file.
     `[Environment]::SetEnvironmentVariable("GITHUB_PAT", (Read-Host "GitHub token" -MaskInput), "User")`
     Older Windows PowerShell has no `-MaskInput`: use Start → "Edit environment variables for your
     account" → New, name `GITHUB_PAT`.
4. Start `claude` in the repo. It asks you to approve the project's MCP servers the first time; approve
   `github` and `playwright`. Check with `/mcp` or `claude mcp list`.

Playwright runs headed by default; ask Claude to resize the browser for phone width (for example 360x800).

## 8. Daily workflow

```bash
git checkout main && git pull
git checkout -b feature/<issue>-<short-desc>
# ... red tests → commit → implement → commit ...
git push -u origin feature/<issue>-<short-desc>
```

Then open a PR (`Closes #<issue>`) and ask your partner to review. See AGENTS.md section 6.

## 9. Deployment (Vercel, #3)

Vercel builds every push. `main` goes to Production; every PR gets its own Preview URL, posted on
the PR by the Vercel bot. The build runs `npm run vercel-build`: `prisma migrate deploy` (applies
new migrations), then `next build`. `npm install` runs `prisma generate` itself (`postinstall`).

| Variable | Production | Preview | Notes |
|---|---|---|---|
| `DATABASE_URL` | Neon `production` branch, **pooled** host | Neon `preview` branch, **pooled** host | Used by the running app |
| `DIRECT_DATABASE_URL` | Neon `production` branch, **direct** host | Neon `preview` branch, **direct** host | Used only by `prisma migrate deploy` |
| `AUTH_SECRET` | its own value | a different value | `openssl rand -base64 32` |

Never set `SEED_PASSWORD`, `SEED_DATABASE`, `E2E_*` or `TEST_DATABASE_URL` in Vercel. Auth.js
trusts the host on Vercel by itself, so `AUTH_URL` isn't needed.

All PRs share the `preview` database. A PR that adds a migration applies it there when it builds,
so after such a PR is closed without merging, reset the `preview` branch from `production` in Neon
(Branches → `preview` → Reset from parent).
