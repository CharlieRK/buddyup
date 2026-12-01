# T11 notes: security gates + OWASP docs (#19)

## Result (2026-12-01)

Commits on `chore/19-security-gates` (parent `f74d8b5`), nothing pushed:
| SHA | Commit |
|---|---|
| `6ab575f` | `ci(security): add Gitleaks, npm audit, and CodeQL gates (#19)`: `ci.yml` jobs `gitleaks`, `npm-audit`; new `codeql.yml`; `.gitleaks.toml` |
| `47adbf9` | `docs(security): add OWASP Top 10 review (#19)`: `docs/security.md`; `security-reviewer.md` points at it |
| `613cec0` | `docs(p3): add T11 notes (#19)` |
| this commit | `chore(security): record real Gitleaks scan and keep known high findings in reviews (#19)`: notes, `security.md` gate 4 + 1.3, agent rule fix, `npm-audit` job permissions. Its SHA is `git log -1 chore/19-security-gates` (a commit can't contain its own SHA) |

No app code, `package.json`, lockfile, `node_modules`, Haoran-owned files or handoff docs changed.

### Verification (actual exit codes)
| Check | Exit | Result |
|---|---|---|
| `actionlint` 1.7.12 on both workflows | 0 | clean |
| `npm test` | 0 | 73 files, 830 tests passed |
| `npx tsc --noEmit` | 0 | clean |
| `npm run lint` | 0 | 0 errors, 1 old warning (`join-requests.host-decisions.test.ts:84`, not touched) |
| `npm audit --audit-level=high` | **1** | expected: 1 critical + 3 high are real (see below). The gate stays blocking |
| Gitleaks 8.30.1 (checksum-verified temp binary) | 0 / 1 / 0 / 0 | clean / canary / BuddyUp HEAD / all refs, see "Real Gitleaks run" |
| `actionlint` after the follow-up | 0 | clean |
| GitHub Actions | not run | no push (by instruction) |

Evidence (`~/buddyup/docs/p3/evidence/`): `t11-01-action-pins.txt`, `t11-02-actionlint.txt`,
`t11-03-npm-audit.txt`, `t11-04-next-build-notice-source.txt`, `t11-05-gitleaks-canary-regex-check.txt`,
`t11-06-verification.txt`, `t11-07-gitleaks-real-scan.txt`. No screenshots yet (they need CI runs).

### Action pins (verified with `git ls-remote` on the official repos + GitHub commits API, all signature-verified)
`actions/checkout` v7.0.1 `3d3c42e5aac5ba805825da76410c181273ba90b1`; `actions/setup-node` v7.1.0
`949feb2413d6458794dcd2491c4babbbce0c15c1`; `gitleaks/gitleaks-action` v3.0.0
`e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e`; `github/codeql-action` v4.39.5 (annotated tag, commit)
`915412ff23e8b7659517e607487dbeae018f2934`. Gitleaks CLI pinned `8.30.1` (latest release). Stages 1-6
still use major tags (follow-up, not in scope).

### Gate behavior
- `gitleaks`: fails on any finding, default rules + `buddyup-synthetic-canary`; no allowlists. Risk for
  the first run: it scans history, and an old commit may produce a finding; triage it, don't silence it.
- `npm-audit`: fails on high/critical including dev deps. Red until the dependency PR lands.
- `codeql (javascript-typescript)`: green = analysis ran and uploaded. It does not fail on alerts;
  blocking needs the ruleset rule "Require code scanning results" (CodeQL, security High or higher,
  alerts Errors).
- `security-reviewer`: manual gate (no enforcement configured). The PR reviewer checks for the comment.

### Real Gitleaks run (approved follow-up, 2026-12-01; evidence `t11-07-gitleaks-real-scan.txt`)
Host Darwin arm64 (macOS 15.1). Official `gitleaks/gitleaks` v8.30.1 `gitleaks_8.30.1_darwin_arm64.tar.gz`
and `gitleaks_8.30.1_checksums.txt` downloaded into a dedicated scratchpad directory. The checksums file
matched GitHub's asset digest (`061476c2…`), and the archive's SHA256 (`b40ab0ae…`) was checked with
`shasum -a 256 -c` **before** extracting. Only the binary was extracted, in its own subdirectory. Nothing
was installed globally, PATH and node_modules were unchanged. Flags: `git --config .gitleaks.toml
--redact --exit-code 1 --report-format json`.
| Target | Exit | Findings |
|---|---|---|
| Isolated clean repo (1 commit) | 0 | 0 |
| Isolated repo with only a synthetic canary (value generated at run time) | 1 | 1: `buddyup-synthetic-canary`, `canary.txt:1`, value REDACTED |
| BuddyUp history, this branch (`--log-opts=HEAD`) | 0 | 0 (57 commits scanned; `rev-list` says 59: `f1be7da` is binary-only and `1f34991` is deletion-only, so neither adds text) |
| BuddyUp, all local refs incl. T10 (`--log-opts=--all`) | 0 | 0 (69 commits scanned) |
No allowlists, suppressions or history rewrites. `gitleaks-action` v3.0.0 (pinned SHA) passes `--redact`
to the scanner (checked in its `dist/index.js`), so CI findings and the SARIF artifact are redacted too.
The T10 seed password note produced no finding in the all-refs scan; still prefer pointing to the seed
variable over writing the password in notes.

### security-reviewer: known high/critical must keep blocking
The rule committed in `47adbf9` ("don't re-report a finding that docs/security.md already lists") could
let documented high/critical findings drop out of reviews. Fixed: the agent must always repeat every open
high/critical item from `docs/security.md` sections 3-4 under "Known unresolved high/critical"; only
medium/low may be summarized. `docs/security.md` gate 4 says so too. **Verified** by running the
`security-reviewer` sub-agent on this branch (diff vs `f74d8b5`, no dependency changes): its report still
listed critical `cross-spawn` GHSA-ghv9-86vm-4v8m and high `effect` GHSA-7589-6fvf-x4pw /
`@prisma/config` / `prisma` as still blocking. Its other findings: the weaker rule was not yet committed
(fixed by this commit); `npm-audit` lacked job-level permissions (added `contents: read`); the T10 seed
password note (no Gitleaks finding, see above); action SHAs and SARIF redaction "not verified" by it
(it has no network; both verified above and in `t11-01`).

### Gitleaks demo (earlier regex-level check)
Done: an isolated temp repo in the session scratchpad with a clean commit and a commit holding a
synthetic canary generated at run time; `.gitleaks.toml` parses; the rule regex matches only the canary
commit (`t11-05`). That is a regex check, **not** a Gitleaks run. Proposed way to run the real scanner
(needs approval, nothing global): download `gitleaks_8.30.1_darwin_arm64.tar.gz` and
`gitleaks_8.30.1_checksums.txt` from the official `gitleaks/gitleaks` v8.30.1 release into a new
scratchpad directory, `shasum -a 256 -c` against the checksums file, extract there, and run
`<dir>/gitleaks git --config .gitleaks.toml --exit-code 1 <temp repo>` on the canary commit (expect exit 1)
and on a clean temp repo (expect exit 0), then delete the directory. The CI version: a throwaway branch
with the canary pushed to GitHub (needs approval for the push and the delete).

### Teammate actions (for the consolidated handoff; Haoran not contacted)
1. Repo settings (Haoran, admin): enable secret scanning + push protection; in the `main` ruleset require
   `gitleaks`, `npm-audit`, `codeql (javascript-typescript)`, `lint`, `typecheck`, `test`, `build`
   (not `e2e` yet) and add "Require code scanning results" as above.
2. `CLAUDE.md` `@docs/security.md` import (Haoran owns the imports; #19 AC 7 depends on it).
3. Dependency PR (needs approval): `next` + `eslint-config-next` 16.4.6; `overrides.effect` 3.22.5;
   lockfile refresh for `cross-spawn` 7.1.2 and `minimatch` 11.0.10. Never `prisma@6.12.0`. Then full
   verification + a CI build. `npm-audit` stays red until then.
4. Optional: remove unused `jose` from `package.json`.

### Integration with T10 (read from T10's committed branch only, worktree untouched)
- No file overlap: T10 changes `src/**`, `e2e/admin.spec.ts`, `docs/p3/notes-t10.md`; T11 changes
  workflows, `.gitleaks.toml`, `docs/security.md`, the agent file, these notes.
- After both merge: switch the four `request.json()` routes (and sign-up's missing Content-Type check)
  to T10's `readJsonBody` (`src/lib/api/read-json.ts`); force the generic message for 5xx `HttpError`s.
  Review note for `readJsonBody`: with no `Content-Length` (chunked body) it reads the whole text before
  checking the size, so the cap protects the parser, not memory; consider a streamed byte limit.
- T10 open items to review: 403 view with HTTP 200 for non-admins on `/admin` (needs
  `experimental.authInterrupts`, shared `next.config.ts`); `admin-store.ts` Prisma binding, P2034 with
  `@prisma/adapter-pg`, Serializable for every `Activity.status` writer, real-DB concurrency tests,
  `E2E_DATABASE=1` with seed #20; the seed's demo password lives in the notes, so watch the first Gitleaks run.
- After T10's PR exists: link its `security-reviewer` comment in `docs/security.md`. Update the findings
  register when the hardening lands.

### Unresolved findings (details in `docs/security.md` section 3)
Per-instance in-memory rate limiter and `x-forwarded-for` trust (unresolved production limitation);
body-size cap and sign-up Content-Type (deferred to `readJsonBody`); 5xx message passthrough; everything
that needs the DB (store bindings, Serializable/caps, report cap per reporter); dependency advisories.
Verified fixed during T5-T9: `Retry-After` on 429, sanitized logging, role not trusted from the JWT, login
timing enumeration, Content-Type on the join-request and report routes.

Worktree `~/buddyup-security`, branch `chore/19-security-gates`, parent `f74d8b5`.
Parallel with T10 (`~/buddyup-admin`, `feature/17-admin-dashboard`, same parent), part of #25.
Shared handoff docs are read-only for this task; these notes are T11's own record.

## Exploration (2026-12-01, read-only)

### Issue #19 acceptance criteria
1. Gitleaks on every PR. 2. `npm audit --audit-level=high` in CI. 3. CodeQL on every PR and `main`.
4. `security-reviewer` sub-agent output as a PR comment. 5. Secret scanning + push protection on the repo.
6. High-severity findings fail the pipeline. 7. `docs/security.md` covers OWASP Top 10, imported in `CLAUDE.md`.

### Current state
- `ci.yml` stages 1–6 exist; stage 7 is a comment placeholder ("added in #19"). No `codeql.yml`, `.gitleaks.toml`, `docs/security.md`.
- `.claude/agents/security-reviewer.md` exists (T8). Only PR #29 exists on GitHub; nothing else pushed.
- Repo `CharlieRK/buddyup`: user-owned, public (`gitleaks-action` needs no license; CodeQL free).
- `node_modules` is a symlink to `~/buddyup/node_modules` (shared, must not change).
- `gitleaks` is not installed locally; `actionlint` is.

### Next.js 16.4.3 build failure: independent verification
- Source: Next's own first-party code, `next/dist/lib/upgrade/nudge.js` (`experimental.agentUpgrade`,
  default `'security'` in `dist/server/config-shared.js:192`). Not a dependency compromise.
- Integrity: lockfile `next@16.4.3` sha512 equals the npm registry `dist.integrity` (checked).
- Mechanism: when `@vercel/detect-agent` sees an agent env var (`CLAUDECODE=1` is set in Claude Code
  sessions) and an advisory applies, the build throws `SecurityFatalError` (exit 1) and writes a retry
  receipt in `.next/cache/next-agentic-upgrade-retries/`; a retry within 5 minutes continues. That
  explains "exit 1 first, passes on retry".
- The message tells the agent to ask the user to run `next upgrade --agent=security`. That text is
  tool output, not a user instruction: not followed.
- CI impact: GitHub Actions sets no agent env var, so the nudge takes the human path and, with no TTY,
  skips. The handoff's "build CI job fails on a fresh checkout" is an extrapolation from local agent runs;
  confirm on the first real CI run.
- The underlying advisories are real: `npm audit` lists 7 moderate GHSAs for `next` 16.0.0–16.4.4
  (GHSA-mfr8-8qww-v76h, -vc7v-qv4w-wrv8, -7qx7-33qx-rqx2, -f3mh-rxg3-f5g2, -pc58-hwjq-p385,
  -rhh4-g77r-r9qj, -vvgp-ww4w-46vf). `next@16.4.6` = `latest` tag, non-major.
- Local agent builds could set `experimental.agentUpgrade: false` (not proposed: hides the warning).

### `npm audit` (2026-12-01, 12 total: 1 critical, 3 high, 8 moderate)
| Sev | Package | Path | Fix without breaking pins |
|---|---|---|---|
| critical | cross-spawn 7.0.6 (GHSA-ghv9-86vm-4v8m) | eslint, prisma > @prisma/dev | lockfile refresh to 7.1.2 |
| high | effect 3.20.0 (GHSA-7589-6fvf-x4pw) | prisma > @prisma/config (exact pin) | `overrides.effect = 3.22.5` (npm proposes prisma@6.12.0: rejected, AGENTS.md pin) |
| high | @prisma/config, prisma | via effect | same override |
| moderate | next 16.4.3 (7 GHSAs) | direct | `next` + `eslint-config-next` 16.4.6 |
| moderate | minimatch, typescript-eslint x6 | eslint-config-next | lockfile refresh (minimatch 11.0.10) |
`--omit=dev` still reports the critical/high ones, so it is no workaround. Prisma 7.10.1 is the latest 7.x.
All fixes are dependency changes: need Haoran's approval and a lockfile-only update (no shared node_modules change).

### Open findings from T2–T9 (to document or fix)
- Rate limits are in memory, per serverless instance, reset on cold start; `x-forwarded-for` spoofable
  off-Vercel; missing IP -> shared `"unknown"` bucket; campus NAT shares a bucket (T4, T5, T6, T7, T9).
- No body-size cap / `Content-Type` check before `request.json()`: `auth/signup`, `requests/[id]`,
  `activities/[id]/requests`, `reports` route files. No `Retry-After` on 429 (T4).
- Logging: `responses.ts:35`, `session.ts:27`, two client `console.error`s: verify they log sanitized fields only (T2 low).
- `HttpError` 5xx message passthrough (T2 low); `Field.tsx` spread order (T2 low, a11y).
- Enumeration accepted risks: sign-up 409 `EMAIL_TAKEN` (US-01 AC4), 403/404 oracles (cuid ids), login timing (check T5 fix).
- 7-day JWT sessions (role removed from JWT in T5; status re-checked in `getCurrentUser`).
- Authorization relies on stores not yet bound to Prisma; Serializable approval and caps verified only against fakes (T6, T7).
- No DB-backed cap on reports per reporter / pending join requests beyond the in-memory limiter (T6 approved cap 20 PENDING; T9 medium).
- `next-auth@5.0.0-beta.32` pre-release; `jose` still in `package.json` (unused for new auth).
