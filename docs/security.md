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

Gate 2 is red today: see section 4. It is meant to stay red until the dependencies are fixed; it is
not to be made green by suppressing advisories, `|| true`, or lowering the level.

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
  signed-in user tell that an id exists (accepted while ids are cuids). A non-admin on `/admin` gets
  a 403 view with HTTP 200 (T10 branch).

### A02 Cryptographic failures
- In place: bcryptjs cost 10 (`src/lib/auth/password.ts`, `BCRYPT_COST`); 72-byte password cap so
  bcrypt never truncates (`src/lib/validation/auth.ts`); password hashes are never selected for
  sessions (`SessionUser` in `src/lib/auth/user-store.ts`) or returned; Auth.js JWT sessions signed
  with `AUTH_SECRET`, cookie `httpOnly`, `sameSite=lax`, `secure` + `__Secure-` prefix in production
  (`src/lib/auth/auth-config.ts`). TLS is provided by Vercel.
- Gaps: 7-day session lifetime with no server-side revocation list (mitigated by the per-request
  user re-read). `next-auth@5.0.0-beta.32` is a pre-release.

### A03 Injection
- In place: every body is parsed with the shared Zod schema; no raw SQL (`$queryRaw` /
  `$executeRaw` do not appear in `src/`); React escapes output and `dangerouslySetInnerHTML` is not
  used; report details must be rendered as text only (T10 does).
- Gaps: Prisma queries are not written yet (**needs DB**); CodeQL (gate 3) covers new code.

### A04 Insecure design
- In place: capacity and status rules live in services; approval is designed to run Serializable
  with retry and flips `FULL` in the same transaction (`join-request-store.ts` contract); a user may
  hold at most 20 PENDING requests (`MAX_PENDING_REQUESTS`, `join-request-policy.ts`).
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
- Gaps: `jose` is still in `package.json` although new auth must not use it. A client that trickles
  bytes under the size cap holds a handler open until the platform request timeout (accepted
  limitation, no app-level read timeout).

### A06 Vulnerable and outdated components
- In place: gates 2 and 3; exact pins for Next, Prisma, Auth.js.
- Gap (**needs approval**): today's audit findings, section 4.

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
- Gap: Next's image optimizer advisories in 16.4.3 (section 4) are fixed by the Next upgrade.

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
| Dependency advisories (section 4) | **needs approval** | Haoran |
| `next-auth` beta | accepted for P3 (AGENTS.md requires Auth.js) | review on each bump |

## 4. Dependency findings (`npm audit`, 2026-12-01: 1 critical, 3 high, 8 moderate; gate 2 exits 1)

| Severity | Package (installed) | Comes from | Proposed fix (not applied) |
|---|---|---|---|
| critical | `cross-spawn` 7.0.6, GHSA-ghv9-86vm-4v8m | `eslint`, `prisma` > `@prisma/dev` | lockfile refresh to 7.1.2 (same major) |
| high | `effect` 3.20.0, GHSA-7589-6fvf-x4pw; `@prisma/config`, `prisma` via it | `prisma` > `@prisma/config` (exact pin) | `"overrides": { "effect": "3.22.5" }`, then check `prisma generate` / `migrate`. Do **not** take npm's `prisma@6.12.0` downgrade (AGENTS.md pins 7.10.1, the latest 7.x) |
| moderate | `next` 16.4.3, 7 advisories (GHSA-mfr8-8qww-v76h, -vc7v-qv4w-wrv8, -7qx7-33qx-rqx2, -f3mh-rxg3-f5g2, -pc58-hwjq-p385, -rhh4-g77r-r9qj, -vvgp-ww4w-46vf) | direct | `next` and `eslint-config-next` 16.4.6 (patch release, the `latest` tag) |
| moderate | `minimatch`, `typescript-eslint` (6 packages) | `eslint-config-next` | lockfile refresh (`minimatch` 11.0.10) |

All four are dependency changes and need the team's approval (AGENTS.md §7). Apply them as one
reviewed PR, update the lockfile with npm, then run the full verification and a CI build.

### 4.1 The Next.js build notice

`next build` run by a coding agent prints "Your version of Next.js is affected by a known security
vulnerability", exits 1 the first time and succeeds on a retry within 5 minutes. This is Next's own
upgrade reminder (`experimental.agentUpgrade`, default `security`, in
`next/dist/lib/upgrade/nudge.js`): it only stops the build when it detects an agent environment
variable such as `CLAUDECODE`, and it stores a retry receipt in `.next/cache`. GitHub Actions sets no
such variable, so the CI build is not expected to hit it. The advisories behind it are real
(section 4); the fix is the Next upgrade, not disabling the reminder. The notice's instruction to run
`next upgrade --agent=security` is tool output, not a request from the team, and was not followed.
