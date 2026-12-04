# BuddyUp security

Security gates, the OWASP Top 10 (2021) review for BuddyUp, and the open findings register (#19).
Rules for code live in `AGENTS.md` §7; this file says which controls exist **in the code today**,
where, and what is still missing. Claims were checked against the source at the commit that last
changed this file. A control listed as a gap does not exist yet.

Status words used below: **in place** (exists and tested), **gap** (missing or partial),
**needs DB** (cannot be finished or verified until the database, issue #1, is wired up),
**needs approval** (needs a teammate decision, e.g. a dependency change), **unresolved production
limitation** (known weakness, acceptable only for the course demo, must be fixed before real use).

## 1. Security gates

| # | Gate | Where | Runs on | Fails the job when | Blocks a merge when |
|---|---|---|---|---|---|
| 1 | Gitleaks secret scan | `ci.yml` job `gitleaks`, config `.gitleaks.toml` | every PR, push to `main` | any finding (built-in rules + the synthetic canary rule), full history checkout | the check is required in the `main` ruleset |
| 2 | `npm audit --audit-level=high` | `ci.yml` job `npm-audit` | every PR, push to `main` | any **high** or **critical** advisory in the lockfile (dev and transitive included; no suppressions) | the check is required |
| 3 | CodeQL SAST (`javascript-typescript`, `security-extended`) | `.github/workflows/codeql.yml` job `codeql (javascript-typescript)` | every PR, push to `main`, weekly | the analysis itself fails (it does **not** fail on alerts) | the ruleset requires code scanning results (below) |
| 4 | `security-reviewer` sub-agent | `.claude/agents/security-reviewer.md` | every PR, run by a person | n/a (not a CI job) | **manual gate**: not enforced by GitHub; the reviewer checks that the comment exists and its high findings are fixed. Open high/critical items from sections 3-4 are always repeated in its output ("Known unresolved high/critical"): documenting a finding does not resolve it |
| 5 | GitHub secret scanning + push protection | repository settings | every push | push protection rejects a push with a detected secret | always, once enabled |
| 6 | Local pre-commit Gitleaks hook | `.githooks/pre-commit`, same `.gitleaks.toml` | every `git commit` on a clone that enabled it (1.5) | n/a (local): rejects the commit on a finding, a scanner error, or a missing / unsupported Gitleaks | nothing on GitHub: it can be skipped (`--no-verify`) or never enabled, so gates 1 and 5 stay required |
| 7 | Automated AI PR review (advisory, C.L.E.A.R.) | `.github/workflows/ai-review.yml` (`anthropics/claude-code-action`, SHA-pinned) | PR opened / reopened / ready for review, or the `ai-review` label | the review could not be produced or contains a credential-like string; **NOT RUN** (green, with a warning) for forks, bots and while `ANTHROPIC_API_KEY` is unset | nothing: advisory comment only, never an approval. Not activated yet (section 6) |

Gate 2 was red until #35 fixed the dependency findings (section 4); `npm audit` now reports 0
vulnerabilities locally. A future advisory must be fixed, not made green by suppressing advisories,
`|| true`, or lowering the level.

### 1.1 CodeQL: running vs. blocking

A green `codeql (javascript-typescript)` check means the analysis ran and uploaded results. High or
critical alerts are blocked only by a ruleset rule. Settings → Rules → Rulesets → the `main` ruleset:

- **Require code scanning results**: tool `CodeQL`, security alerts threshold **High or higher**,
  alerts threshold **Errors**. PRs that introduce new High/Critical alerts cannot merge.
- PRs from forks get a read-only token and cannot upload results; the team works on branches in the
  repo, so this does not affect us, but a fork PR's CodeQL check is not evidence.

### 1.2 Repository settings needed (admin: Haoran, repo owner)

Settings → Code security: enable **Secret scanning** and **Push protection** (free for public
repositories). Settings → Rules → Rulesets, `main` ruleset, **Require status checks to pass** with
these check names (job names as they appear on a PR):

`gitleaks`, `npm-audit`, `codeql (javascript-typescript)`, plus `lint`, `typecheck`, `test`,
`build` from #2. Do not require `e2e` until it really runs (see `ci.yml`). Add **Require code
scanning results** as in 1.1. Optional: require one approving review, which is also where the
manual gate 4 is checked.

### 1.3 Demonstrating that the secret gate fails

`.gitleaks.toml` keeps Gitleaks' default rules and adds `buddyup-synthetic-canary`, which matches
the prefix `BUDDYUP_SYNTHETIC_CANARY_` followed by 32 upper-case hex characters. It looks like no
real credential format. Demonstrate it only in an isolated temporary repository, never in this one:
generate a value at run time, commit it in the temp repo, run `gitleaks git --config .gitleaks.toml`
(expect exit 1), and run it on a clean commit (expect exit 0). No canary value is ever committed here.
Done on 2026-12-01 with the checksum-verified Gitleaks 8.30.1 binary: clean repo exit 0, canary-only
repo exit 1 (`buddyup-synthetic-canary`, value redacted), BuddyUp history (this branch and all local
refs) exit 0 with no findings. `gitleaks-action` passes `--redact`, so findings in CI logs and the
uploaded SARIF are redacted too.

### 1.4 Supply chain of the workflows

The security jobs pin actions to full commit SHAs, verified against the official repositories
(`actions/checkout` v7.0.1, `actions/setup-node` v7.1.0, `gitleaks/gitleaks-action` v3.0.0,
`github/codeql-action` v4.39.5); the Gitleaks CLI version is pinned (`8.30.1`). Stages 1-6 still use
major tags (follow-up). Workflows default to `permissions: contents: read`; only CodeQL gets
`security-events: write`.

### 1.5 Local pre-commit secret scan (gate 6)

Gate 1 finds a secret only after it has been pushed, when it is already in the remote history and
must be rotated. Gate 6 stops it before the commit exists. Both use the same `.gitleaks.toml`.

**What the hook does.** `.githooks/pre-commit` runs
`gitleaks git --pre-commit --staged --config <repo>/.gitleaks.toml --redact --verbose --exit-code 99`
from the repository root. That scans the staged diff (the index) only: unstaged edits and
untracked files are not part of the commit and are not scanned; a staged secret is blocked even if
the working copy no longer contains it. Findings print rule, file and line with the value shown as
`REDACTED`. The hook only reads: it never runs `git add`, `git stash` or edits files.

| Situation | Result |
|---|---|
| No finding | commit proceeds; prints `Gitleaks <version>: no secrets found in staged changes.` |
| Finding (Gitleaks exit 99) | commit rejected: `commit blocked: Gitleaks found a possible secret ...` |
| Gitleaks errors (any other exit, e.g. malformed config, which Gitleaks reports as exit 1) | commit rejected: `Gitleaks failed (exit N); staged changes were NOT scanned.` |
| Gitleaks not on PATH / `GITLEAKS_BIN` not an executable file | commit rejected, with install instructions |
| Not Gitleaks 8.19+ 8.x (the `git --pre-commit --staged` syntax) | commit rejected: `unsupported Gitleaks version` |
| `.gitleaks.toml` missing, or git cannot produce the staged diff | commit rejected |
| Scanner path relative, or inside the repository (e.g. `.` or an empty entry in `PATH`) | commit rejected, the file is not run |
| git older than 2.31 (cannot apply the config overrides below) | commit rejected |

Exit 99 is used for findings because Gitleaks also exits 1 on fatal errors; with the default code a
broken config would look like a finding, and the hook could not say "not scanned". The extra
`git diff --cached` check exists because Gitleaks 8.30.1 reports "no leaks found" when its own
`git diff` call fails. There is no skip variable. A Gitleaks version other than 8.30.1 (the CI pin)
is allowed but noted.

Gitleaks reads the output of `git diff`, which the developer's own git config can change. The
security reviews of this hook found, and the tests confirmed with 8.30.1, that `color.ui=always`,
`color.diff=always`, a textconv diff driver, a `diff.<driver>.binary=true` driver or a global
`core.attributesFile` marking files `-diff` made Gitleaks see nothing and pass a staged canary.
The hook therefore forces neutral settings for the scan's git processes through `GIT_CONFIG_COUNT`
(colour off, default `a/` `b/` prefixes, `diff.relative=false`, `core.quotePath=true`,
`core.attributesFile=/dev/null`, every configured `diff.<driver>.textconv` replaced by `cat` and
every `diff.<driver>.binary` set to `false`; a `git -c` on the commit command was tested and does
not undo them), and it unsets `GITLEAKS_CONFIG` and `GITLEAKS_CONFIG_TOML` so only `.gitleaks.toml`
applies. Staged files that git still treats as binary are listed as "not scanned" on every commit.

**1. Install Gitleaks** (once per machine, user-level, no admin rights needed for the release
binary). CI pins 8.30.1; any 8.19+ 8.x works.

- macOS: `brew install gitleaks`, or the `darwin_arm64` / `darwin_x64` archive below.
- Linux: from https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1 download
  `gitleaks_8.30.1_linux_<arch>.tar.gz` and `gitleaks_8.30.1_checksums.txt`, run
  `sha256sum --check --ignore-missing gitleaks_8.30.1_checksums.txt` (macOS: `shasum -a 256 -c`),
  then extract `gitleaks` into a directory on your `PATH` (e.g. `~/.local/bin`).
- Windows (Git for Windows): the same release page, `gitleaks_8.30.1_windows_<arch>.zip`; in
  PowerShell compare `(Get-FileHash .\gitleaks_8.30.1_windows_x64.zip).Hash` with the line in the
  checksums file, extract `gitleaks.exe` into a folder on your user `PATH`.
- A binary off `PATH` also works: set `GITLEAKS_BIN=/absolute/path/to/gitleaks` in your shell.
  Keep it outside the repository: the hook refuses relative paths and binaries inside the repo.
- Git 2.31 or later is needed (`git --version`).

Check: `gitleaks version` prints `8.x.y`.

**2. Enable the tracked hook** (once per clone). Committing a script to `.githooks/` does not
activate it: Git only runs hooks from `.git/hooks/` or from the directory named by
`core.hooksPath`, and neither is ever set by a clone or a pull. First look at what is already
configured, so nothing is overwritten:

```sh
git config --show-origin --get-all core.hooksPath   # anything printed? see "Existing hooks" below
ls "$(git rev-parse --git-path hooks)"              # any file not ending in .sample?
```

If both print nothing, enable the hook for this repository only (no `--global`):

```sh
git config --local core.hooksPath .githooks
```

The same command works in Git Bash, PowerShell and cmd on Windows (Git for Windows runs hooks with
its bundled `sh`; `.gitattributes` keeps them LF). The setting is stored in the repository's shared
config, so it applies to every `git worktree` of this clone, each using its own checkout's
`.githooks/`.

*Existing hooks.* If `core.hooksPath` is already set (e.g. a global hooks directory), or
`.git/hooks/` has your own `pre-commit`, don't replace it: setting `core.hooksPath` would make Git
ignore `.git/hooks/`. Instead call the BuddyUp hook from your existing `pre-commit` and stop if it fails
(the `if` keeps a global hook working in repositories without `.githooks/`):

```sh
buddyup_hook="$(git rev-parse --show-toplevel)/.githooks/pre-commit"
if [ -f "$buddyup_hook" ]; then sh "$buddyup_hook" || exit 1; fi
```

To turn gate 6 off again: `git config --local --unset core.hooksPath`.

**3. Verify it is active.**

```sh
git config --get core.hooksPath   # expect: .githooks
sh .githooks/pre-commit           # expect: "no secrets found in staged changes." and exit 0
sh .githooks/pre-commit.test.sh   # 83 behaviour checks in throwaway repos (needs Gitleaks)
```

From then on every `git commit` prints `pre-commit: Gitleaks 8.x.y: no secrets found in staged
changes.` before the commit summary; if that line is missing, the hook is not active.

The behaviour tests create temporary repositories, enable the hook there the documented way, and run
real `git commit`s: clean commit accepted; synthetic canary blocked and redacted; corrected commit
accepted; missing scanner, failing scanner, malformed or missing config and non-8.x binary blocked;
unstaged and untracked canaries excluded; spaced and non-ASCII paths; `git commit -a`; the
developer git settings above (also passed with `git -c`); the "not scanned" note for binary
files; a `GITLEAKS_CONFIG_TOML` override; a fake `./gitleaks` found through `.` in `PATH`. The canary is generated at run
time and never written to this repository. The tests are local only for now: CI does not install
Gitleaks for them (follow-up).

**Limitations.**

- Local hooks are advisory. `git commit --no-verify`, never enabling the hook, unsetting
  `core.hooksPath`, editing the hook or pointing `GITLEAKS_BIN` at another program all skip it.
  Gates 1 (CI Gitleaks over the full history) and 5 (push protection) are the enforced controls and
  stay required.
- It scans what Git sees as text in the staged diff with the working copy's `.gitleaks.toml`. A
  config change in the same commit (or an uncommitted one) changes what is scanned locally, and a
  rule such as `binary` or `-diff` in a tracked `.gitattributes` or in `.git/info/attributes` turns
  a text file into "Binary files differ", which is not scanned (the hook names such files; CI's
  `git log -p` is affected the same way by tracked rules). Reviewers must treat any
  `.gitleaks.toml`, `.gitleaksignore`, `.gitattributes` or `gitleaks:allow` change as a security
  change. Gitleaks honours `.gitleaksignore` and inline `gitleaks:allow` comments in both
  the hook and CI; neither exists in this repository today.
- Rule-based detection misses secrets that match no rule (e.g. short or low-entropy passwords) and
  can report false positives; it is not a reason to put secrets near the code.
- It runs on `git commit` and `git commit --amend` only. Checked with git 2.39: `git cherry-pick`,
  `git revert`, `git rebase` and the commit made by `git merge` do not run pre-commit; neither do
  `git am` (it runs the applypatch hooks), `git commit-tree` or clients that skip hooks. Commits made that way are covered by gate 1.
- The config overrides cover the settings known to change the diff (tested above); a git setting
  not in that list could still change what Gitleaks reads. The `git diff` pre-check covers a failing
  `git diff`, not every way the scanner could read less than the full staged diff.
- Tested on macOS (git 2.39, `/bin/sh`, bash, dash). Linux should behave the same; Git for Windows
  was not tested (the hook is POSIX sh and every failure there blocks the commit; the
  inside-repository check for `GITLEAKS_BIN=C:\...` paths is untested).

## 2. OWASP Top 10 (2021) for BuddyUp

### A01 Broken access control
- Risk: acting as another user (withdrawing someone else's request, approving for an activity you
  don't host), reaching admin functions, reading reports.
- In place: route handlers call `requireUser()` (`src/lib/auth/session.ts`) before reading the body;
  `getCurrentUser()` re-reads the user on every request, so suspended, deleted or demoted users lose
  access at once and the role never comes from the JWT. `requireAdmin()` checks the re-read role.
  `src/proxy.ts` redirects signed-out page requests (convenience only; the authoritative checks
  are `requireUser()` / `requirePageUser()` in `src/lib/auth/page-auth.ts`). Host-only and
  owner-only rules are enforced in services (`src/lib/services/join-requests.ts`, `reports.ts`).
  Ids are validated before lookup (`isValidResourceId`). Reports are write-only for users.
  Profiles (#6): `/api/v1/users/me` takes the user id only from the session and a strict schema
  (email, role, status rejected); `/api/v1/users/:id` returns name, major, year and interests only
  and the same 404 for missing, suspended and malformed ids. Profile text rejects Unicode control
  and format characters (bidi overrides, zero-width) after NFKC, against spoofed names.
- Gaps: ownership checks run against store fakes; real queries are **needs DB**. 403 vs 404 lets a
  signed-in user tell that an id exists (accepted while ids are cuids).
- Decided limitation (US-13 AC1, #39 review): a signed-in non-admin on the `/admin` **page** gets a
  403 view with **HTTP 200** and no admin data rendered; every admin **API** route returns a real
  **HTTP 403** (`requireAdmin()`). The page cannot send a 403 status because the role check runs inside
  `<Suspense>` under Cache Components, so the status is already streamed; `forbidden()` needs
  `experimental.authInterrupts`, which is experimental in Next 16 and stays off. The authorization
  boundary is the API and the server-side check, not the status code. See section 3.

### A02 Cryptographic failures
- In place: bcryptjs cost 10 (`src/lib/auth/password.ts`, `BCRYPT_COST`); 72-byte password cap so
  bcrypt never truncates (`src/lib/validation/auth.ts`); password hashes are never selected for
  sessions (`SessionUser` in `src/lib/auth/user-store.ts`) or returned; Auth.js JWT sessions signed
  with `AUTH_SECRET`, cookie `httpOnly`, `sameSite=lax`, `secure` + `__Secure-` prefix in production
  (`src/lib/auth/auth-config.ts`). TLS is provided by Vercel.
- Gaps: 7-day session lifetime with no server-side revocation list (mitigated by the per-request
  user re-read). `next-auth@5.0.0-beta.32` is a pre-release.
- Resolved (#35): `jose` is no longer a direct dependency, so no hand-rolled JWT code path is
  available. It stays in the lockfile (6.2.19) only as `next-auth` > `@auth/core`'s own dependency.

### A03 Injection
- In place: every body is parsed with the shared Zod schema; no raw SQL (`$queryRaw` /
  `$executeRaw` do not appear in `src/`); React escapes output and `dangerouslySetInnerHTML` is not
  used; report details must be rendered as text only (T10 does).
- Gaps: Prisma queries are not written yet (**needs DB**); CodeQL (gate 3) covers new code.

### A04 Insecure design
- In place: capacity and status rules live in services; approval is designed to run Serializable
  with retry and flips `FULL` in the same transaction (`join-request-store.ts` contract); a user may
  hold at most 20 PENDING requests (`MAX_PENDING_REQUESTS`, `join-request-policy.ts`).
- Gap, fixed locally, not yet in this branch: the retry only recognised Prisma's `P2034`. With
  `@prisma/adapter-pg` a Postgres serialization failure (SQLSTATE 40001) arrives as a
  `DriverAdapterError` with **no `code`** and `cause: { kind: "TransactionWriteConflict", originalCode:
  "40001" }` (Haoran's probe on Postgres 16, Prisma 7.10.1, 3/3 runs, #38 review). Capacity stayed safe
  (one transaction committed, the other rolled back), but the losing request got **500 instead of a
  retry and then 409 `CONCURRENT_UPDATE`**, in approvals (`join-requests.ts`) and in admin
  `REMOVE_ACTIVITY` (`admin.ts`). See section 3 for the fix and its status.
- Gaps: the Serializable / rollback guarantees are tested only against fakes (**needs DB**: parallel
  approvals at capacity − 1, approve vs withdraw, approve vs cancel, two admins on one report);
  every other writer of `Activity.status` must also run Serializable. No database-backed cap on
  reports per reporter.

### A05 Security misconfiguration
- In place: `.env*` is git-ignored and `.env.example` documents variables; CI uses dummy values
  only; 500 responses are generic (`errorResponse` in `src/lib/api/responses.ts`); workflows use
  least-privilege permissions.
- In place (#19): every `HttpError` with status 5xx gets the generic `INTERNAL_ERROR` response and
  logs only the error name and code (`errorResponse`); 4xx messages are unchanged.
- Resolved (#35): the unused `jose` was removed from `package.json`.
- Gaps: a client that trickles
  bytes under the size cap holds a handler open until the platform request timeout (accepted
  limitation, no app-level read timeout).

### A06 Vulnerable and outdated components
- In place: gates 2 and 3; exact pins for Next, Prisma, Auth.js.
- Resolved (#35): the 2026-12-01 audit findings (section 4). `npm audit` now reports 0
  vulnerabilities, so gate 2 starts from a clean lockfile.

### A07 Identification and authentication failures
- In place: sign-up limited to `@northeastern.edu` after normalisation; generic login error; a
  dummy bcrypt comparison for unknown emails against timing enumeration (`src/lib/auth/authorize.ts`);
  suspended users can't sign in or use a session; rate limits on sign-up (5 / 15 min per IP) and
  sign-in (5 per IP + email, 20 per IP, `src/lib/auth/login-rate-limit.ts`) with `Retry-After`.
- Gaps: rate limiting is in memory (section 3, unresolved production limitation); sign-up reveals
  a taken email through 409 `EMAIL_TAKEN`, which US-01 AC4 requires (kept, limited only by the
  rate limit).

### A08 Software and data integrity failures
- In place: `npm ci` from the committed lockfile; SHA-pinned security actions; no Server Actions
  (all mutations go through `/api/v1`).
- Note: a lockfile `integrity` hash that matches the registry shows which tarball the lockfile
  pins; it does not prove that files already in `node_modules` are unmodified. CI installs fresh.

### A09 Security logging and monitoring failures
- In place: server logs carry only an error name and code, never messages, stacks, bodies,
  sessions or tokens (`responses.ts`, `session.ts`, the My activities and Manage requests pages).
  T10 adds an ids-only audit log for admin actions.
- Gaps: no central log sink or alerting; failed sign-ins are not counted anywhere beyond the
  in-memory limiter.

### A10 Server-side request forgery
- In place: the server fetches no user-supplied URLs; no image proxying of remote hosts is configured.
- Resolved (#35): Next's image optimizer advisories in 16.4.3 (section 4); `next` is now 16.4.6.

## 3. Open findings register (from T2-T10 security reviews, verified against the source)

| Finding | Status | Where / next step |
|---|---|---|
| In-memory rate limiter: per serverless instance, resets on cold start; real limit is higher than configured | **unresolved production limitation** | `src/lib/auth/rate-limit.ts`; needs a shared store (e.g. Upstash Redis, a new dependency: **needs approval**) or DB-backed counters (**needs DB**) |
| `getClientIp` trusts the first `x-forwarded-for` (spoofable when reached without Vercel's proxy); missing header -> one shared `"unknown"` bucket; campus NAT shares one IP bucket | **unresolved production limitation** | same file; prefer the platform-provided IP |
| No body-size cap before `request.json()` | **resolved (#19)** | All JSON routes use `readJsonBody` (`src/lib/api/read-json.ts`): Content-Length pre-check, then a streamed byte count that cancels the stream at the first byte over the cap (no full buffering, a lying or missing Content-Length is still bounded), strict UTF-8, oversize = 400 `VALIDATION_ERROR`. Caps: signup 4 KB, join request 4 KB, report 4 KB, status update 256 B, admin 1 KB. Tests: `*.hardening-body.test.ts`. Auth.js form-encoded `/api/auth/*` is out of scope |
| Sign-up accepts any `Content-Type` | **resolved (#19)** | `auth/signup/route.ts` now requires `application/json` through `readJsonBody`; ordering stays rate limit first, then body. The other routes keep their early `isJsonContentType` check so the 400-before-404 order is unchanged |
| `Retry-After` on 429 | **in place** (fixed T5-T7) | `rateLimited()` in `responses.ts`; Auth.js sign-in in `login-rate-limit.ts` |
| Raw error objects in logs | **in place** (fixed T2-T7) | all four `console.error` calls log `errorName` (and `code`) only |
| `HttpError` 5xx message passthrough | **resolved (#19)** | `responses.ts`: 5xx `HttpError`s return the generic body; covered by `responses.hardening-body.test.ts` |
| Slow-body (trickle) clients under the size cap | **accepted limitation** (low) | Relies on the platform request timeout; no app-level read timeout |
| Role stale in the JWT for 7 days | **in place** (fixed T5) | role re-read in `getCurrentUser()` |
| Login timing enumeration | **in place** (fixed T5) | `DUMMY_PASSWORD_HASH` in `authorize.ts` |
| Sign-up email enumeration (409, US-01 AC4) | kept by requirement | limited only by the rate limiter |
| Stores not bound to Prisma; authorization, caps, Serializable approval verified only with fakes | **needs DB** | `user-store.ts`, `join-request-store.ts`, `report-store.ts`, T10 `admin-store.ts`, T13 `profile-store.ts`; stores fail closed (500) until #1 |
| No DB-backed cap on reports per reporter | **needs DB** | T9 medium; count reports per reporter per 24 h in `createReport` |
| Serializable retry doesn't recognise `@prisma/adapter-pg` conflicts (500 instead of 409) | **gap → fixed locally (T25), pending publication, integration and real-database verification** | Found by Haoran on a real Postgres (#38/#39 reviews; section 2, A04). Fix: one shared `isSerializationFailure()` in `src/lib/services/serializable.ts`, which matches `P2034` **or** a structured `cause.kind === "TransactionWriteConflict"` / `cause.originalCode === "40001"` (never the message text); `join-requests.ts` and `admin.ts` import it and the private P2034-only copy in `admin.ts` is gone. Red → green: `b08756d` → `ee07650` on local `review/38-serialization`, `649f503` → `2bf4db4` on local `review/39-admin`. **Not in this branch's history** and not pushed. Verified only with fakes that throw the adapter's error shape; the real two-approvals test against `TEST_DATABASE_URL` comes with the store bindings (Haoran). Keep this row open until that test is green in CI |
| Real-database tests never ran in CI | **gap → configured locally (T26), pending publication and #36** | Section 5. Today there are no migrations and no `*.integration.test.ts` on this branch, so the step reports PENDING: **no database test has run in CI yet** |
| An activity report cannot suspend the activity's host | **decision (not a gap)**, Sijia, #39 review | Resolving an activity report (dismiss, remove activity) stays separate from suspending a user. `SUSPEND_USER` on a `targetType: ACTIVITY` report stays 400, and there is no "Suspend host" button. To suspend a host, an admin acts on a **user** report about them, or uses the API-only `PATCH /api/v1/admin/users/:id`. Reason: an action taken from a report applies to that report's target only, and suspending a person stays a deliberate, separate decision about that user. Revisit if moderation needs it (Haoran was fine with either option) |
| `/admin` page returns HTTP 200 with a 403 view for a signed-in non-admin | **accepted limitation** (decided in the #39 review) | API routes return a real HTTP 403; the page renders no admin data. Section 2, A01. Recorded against US-13 AC1 as "page: 403 view, HTTP 200; API: 403" |
| Dependency advisories (section 4) | **resolved (#35)** | `next` / `eslint-config-next` 16.4.6, `overrides.effect` 3.22.5 (Prisma stays 7.10.1), lockfile refresh, `jose` removed; `npm audit`: 0 |
| `next-auth` beta | accepted for P3 (AGENTS.md requires Auth.js) | review on each bump |

## 4. Dependency findings (resolved by #35)

`npm audit` on 2026-12-01: 1 critical, 3 high, 8 moderate (gate 2 exited 1). After #35, merged
2026-12-03: **0** vulnerabilities at every severity (re-checked on this branch on 2026-12-03).

| Severity | Package (was installed) | Comes from | Fix (applied in #35) | Now installed |
|---|---|---|---|---|
| critical | `cross-spawn` 7.0.6, GHSA-ghv9-86vm-4v8m | `eslint`, `prisma` > `@prisma/dev` | lockfile refresh (`npm audit fix`, no `--force`) | 7.1.2 |
| high | `effect` 3.20.0, GHSA-7589-6fvf-x4pw; `@prisma/config`, `prisma` via it | `prisma` > `@prisma/config` (exact pin) | `"overrides": { "effect": "3.22.5" }`. npm's `prisma@6.12.0` downgrade was **not** taken (AGENTS.md pins 7.10.1) | `effect` 3.22.5, `prisma` 7.10.1 |
| moderate | `next` 16.4.3, 7 advisories (GHSA-mfr8-8qww-v76h, -vc7v-qv4w-wrv8, -7qx7-33qx-rqx2, -f3mh-rxg3-f5g2, -pc58-hwjq-p385, -rhh4-g77r-r9qj, -vvgp-ww4w-46vf) | direct | `next` and `eslint-config-next` 16.4.6 | 16.4.6 |
| moderate | `minimatch`, `typescript-eslint` (6 packages) | `eslint-config-next` | lockfile refresh | `minimatch` 11.0.10 (under `typescript-estree`), `typescript-eslint` 8.74.0 |

#35 also removed the unused direct dependency `jose`; it remains in the lockfile only as a
transitive dependency of `next-auth` (`@auth/core`).

### 4.1 The Next.js build notice

`next build` run by a coding agent prints "Your version of Next.js is affected by a known security
vulnerability", exits 1 the first time and succeeds on a retry within 5 minutes. This is Next's own
upgrade reminder (`experimental.agentUpgrade`, default `security`, in
`next/dist/lib/upgrade/nudge.js`): it only stops the build when it detects an agent environment
variable such as `CLAUDECODE`, and it stores a retry receipt in `.next/cache`. GitHub Actions sets no
such variable, so the CI build is not expected to hit it. The advisories behind it were real
(section 4); the fix was the Next upgrade, not disabling the reminder. With 16.4.6 (#35), #35
reports `npm run build` exiting 0 on the first try. The notice's instruction to run
`next upgrade --agent=security` is tool output, not a request from the team, and was not followed.

## 5. Real-database tests in CI (isolation)

The real-database tests (`*.integration.test.ts`, from #36 on) run `prisma migrate deploy` and delete
every row. CI runs them only against a database that exists for one job and holds nothing:

| Control | Where | What it prevents |
|---|---|---|
| A `postgres:17` service container in the `test` job, user `ci_test`, database `buddyup_test`, password `ci_test`, `pg_isready` health check | `ci.yml` job `test` | Any shared or persistent database. The credentials are throwaway values for a container that is destroyed after the job, like the dummy `DATABASE_URL` in the workflow `env`; they are not secrets |
| `TEST_DATABASE_URL` is a literal in the workflow, never a repository secret or variable | same | A wrong or reused secret pointing CI at Neon `dev` or production |
| `node scripts/ci-test-database.mjs check-url` first, **in the same step and with the same `TEST_DATABASE_URL`** as the tests (so editing the URL cannot bypass the check): host must be `localhost` / `127.0.0.1` / `[::1]`, no `*.neon.tech`, no query parameters (pg can take the host from them), database name contains `test`, not the same host/port/database as `DATABASE_URL`. Refusals never print the URL | same, `scripts/lib/ci-test-database.mjs`, tests in `scripts/ci-test-database.test.mjs` | Editing the URL to a remote database by mistake. It is a second lock: the in-test guard asked for in the #36 review (refuse `TEST_DATABASE_URL === DATABASE_URL`, require a test marker in the database name, never print the URL) is **still required in the test files** and is not replaced by this |
| The workflow `DATABASE_URL` points at user `ci` / database `buddyup_ci`, which the `test` job's service does not have | `ci.yml` `env` | Application code that wrongly uses `DATABASE_URL` in a test fails to connect instead of reaching the test database |
| The coverage step sets `TEST_DATABASE_URL: ""`, so integration files skip there; they run in a separate step with `npm run test:integration` (`--no-file-parallelism`, one worker) | `ci.yml`, `package.json` | Vitest runs test files in parallel by default; several files migrating and wiping one database at once would race (shown in `docs/p3/evidence/t26-02-vitest-concurrency-probe.txt`). Tests inside one file run in order unless a file opts into `describe.concurrent`, which integration files must not do |
| The step runs only when `prisma/migrations` and `*.integration.test.ts` both exist, otherwise it reports **PENDING** in the job summary; `check-report` fails the step when zero tests ran or any was skipped | `ci.yml` | Reporting a skipped or empty database run as a pass |

Status: **configured locally (T26), not yet run on GitHub.** This branch has no migrations and no
integration test files, so the step is PENDING. Local runs: `docs/setup.md` §4 (only
`npm run test:integration`, only against a throwaway local database).

## 6. Automated AI PR review (T21): trust model and accepted risks

Configured on `chore/2-ci-final-gates`, **not activated** (needs the `ANTHROPIC_API_KEY` repository secret) and **never run**.
Activation steps and cost: `docs/p3/evidence/t21-04-activation.md`.

- **Split jobs.** `review` holds the Anthropic key with a read-only `GITHUB_TOKEN` (`contents`, `pull-requests`, `issues`: read);
  `post` holds `pull-requests: write` with no secrets, no checkout and no PR code. Workflow default `permissions: {}`.
- **Trigger.** `pull_request` only, never `pull_request_target`. Forks, bots and drafts are skipped (gate step, plus the action's
  own `allow_fork_prs: "false"` and write-access check). Comments made with `GITHUB_TOKEN` start no workflow, so it cannot loop.
- **What Claude can do.** Reads inside the workspace only: Bash, edits, web access and sub-agents are denied, reads of `.git/`,
  `~/.gitconfig`, `/proc`, `/sys`, `/etc` and the runner's temp directory are denied, `--permission-mode default` has no allow
  rules, and `--setting-sources user` / `--strict-mcp-config` keep the repository's `.claude/settings.json` (which allows `npm test`)
  and `.mcp.json` from applying. PR text, code, the diff and the linked issue are data; the review policy is in the workflow.
- **Output.** JSON with a fixed schema; the `post` job neutralises `&`, `@mentions`, `#N` references, raw HTML and images before
  posting one comment. Links stay clickable.
- **Accepted risk: a collaborator can change the workflow in their own PR.** Same-repository `pull_request` runs use the PR's copy of
  `ai-review.yml`, so someone with write access could rewrite it to print or send out `ANTHROPIC_API_KEY`. That is the trust GitHub
  already gives collaborators. Mitigations if needed: a spend-limited key in its own Console workspace (recommended in
  `t21-04-activation.md`), and later an Environment with required reviewers around the secret (a repository setting, not done).
- **Accepted limitation: the credential check is best effort.** The review JSON passes through step `env`, which the step log shows,
  so a blocked review is still visible in the run log; GitHub masks only exact registered secrets. The real control is that Claude
  cannot read secrets.
