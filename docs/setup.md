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
channel). `DATABASE_URL` exists once issue #1 (Neon) is done; `AUTH_SECRET` once #4/#5 start.
Don't paste `.env` contents into Claude Code.

## 4. Check that everything works

```bash
npm run dev          # http://localhost:3000
npm test && npx tsc --noEmit && npm run lint
npm run test:e2e     # desktop and mobile web (Pixel 7 viewport)
```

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
