# T10 notes: admin moderation dashboard (#17, US-13), built in a worktree for #25

**Worktree** `~/buddyup-admin`, branch `feature/17-admin-dashboard`, parent `feature/16-reports` @
`f74d8b560bcd198141b1ab9f73526a1a0678d4db` (stacked on T9; the PR base is T9, not main). Built in
parallel with T11 in `~/buddyup-security` (#25 evidence: `t10-wt-01-worktree-list.png`,
`t10-wt-02-two-sessions.png`).

| Commit | What |
|---|---|
| `4e451e0` | red: failing tests for every module (written by the **test-writer** subagent from a fixed contract) |
| `a3359d5` | green: services, store contract, 3 routes, `/admin` page, components |
| `b600c24` | E2E `e2e/admin.spec.ts` (signed-out checks run; DB scenarios skipped) |
| `91d182b` | red: hardening tests for the **security-reviewer** low findings |
| `cb3fc89` | green: no-store on every admin response, 1 KB body cap, ids-only audit log |

Nothing pushed, no PR, no new dependencies.

## Results (exit codes checked, logs in `~/buddyup/docs/p3/evidence/t10-verify-*.txt`)

- `npm run test:coverage`: exit 0, 88 files / 1056 tests, line coverage 98.0% overall.
- `npx tsc --noEmit`: exit 0, after `npx next typegen` (new routes need the generated `RouteContext` types).
- `npm run lint`: exit 0, 0 errors, 1 old warning (`join-requests.host-decisions.test.ts`).
- `npm run build`: exit 0 (`/admin`, `/api/v1/admin/reports`, `/reports/[id]`, `/users/[id]` listed). Two caveats:
  1. Turbopack can't resolve `next` through the worktree's `node_modules` symlink to `~/buddyup` ("Could not find the Next.js package"). The build only ran after **temporarily** adding `turbopack.root: "/Users/sijiachen"` to `next.config.ts`; the file was restored straight away (`git diff` clean) and nothing was committed. CI isn't affected because it has a real `node_modules`.
  2. The first attempt stopped with Next's `SecurityFatalError` advisory notice ("affected by a known security vulnerability", the 16.4.3 advisory already recorded in the handoff). The retry passed. **Upgrade recommendation: Next 16.4.3 → 16.4.6.** That's a dependency change, so it needs Haoran's OK (T11 scope).
- E2E on **port 3110** (`next start`, temporary uncommitted Playwright config, now deleted): exit 0, 42 passed, 36 skipped. Admin: 8 passed (4 signed-out checks × desktop and mobile), 4 skipped (DB). The `[auth][error] UntrustedHost` lines in the log come from `next start` without `AUTH_TRUST_HOST`; auth fails closed, which is what the signed-out tests expect.
- Browser (Playwright MCP, port 3110): `/admin` signed out redirects to `/login?callbackUrl=%2Fadmin`, at desktop and 360 px (`t10-01-…`, `t10-02-…`). **The dashboard itself was NOT seen in a real browser**: the store fails closed until #1, so there's no real data and no fake data. Its UI is covered by jsdom tests only.

## Acceptance criteria → tests

| AC | Covered by |
|---|---|
| 1 Only admins (others 403) | `admin.test.ts` (401/403, store never touched), each route test ("returns 401 when not signed in", 403 USER, auth before body/id), `AdminDashboardContent.test.tsx` (403 view, service not called), E2E redirect + 401s |
| 2 Lists open reports with target, reason, reporter, date | `admin.test.ts` listOpenReports (DTO, removed target, newest first, no leaks), GET route test, `AdminReportsTable.test.tsx` |
| 3 Dismiss / remove activity / suspend user | `admin.test.ts` (every branch), `admin.concurrency.test.ts` (rollback, concurrent admins, duplicate resolution, P2034 retry, siblings untouched), PATCH route tests, table confirm/toast/error tests, `client.test.ts` |
| 4 Suspended users can't log in, clear message | `session.suspension.test.ts` (an existing session dies after suspension; passed already in red because T5 revalidation covers it), GET route 401 for a suspended account; the message itself is the existing `LoginForm` test (T5). Not verified with a real suspended user |
| 5 Stats | `getAdminStats` tests (now − 7 days), `AdminStats.test.tsx`, dashboard test |

## Decisions implemented (all approved)

- `requireAdmin()` comes first in every handler. `/admin` uses `requirePageUser("/admin")` and then a role check before any data is loaded. The services check again with `assertAdmin`. The role is always re-read from the DB.
- `resolveReport` order: 404, then 409 INVALID_STATE (not OPEN), then 400 (action doesn't fit the target type), then the side effect, then the report CAS. Every failure throws inside the transaction callback, so side effects roll back.
- REMOVE_ACTIVITY: Serializable with up to `MAX_SERIALIZATION_ATTEMPTS` (3) tries on P2034, then 409 CONCURRENT_UPDATE. OPEN/FULL → CANCELLED; an already CANCELLED activity is left alone and the report is still ACTIONED; COMPLETED → 409 INVALID_STATE; a missing activity → 409 TARGET_REMOVED.
- SUSPEND_USER (USER reports only): ReadCommitted. Self → 403, admin target → 403, missing → 409 TARGET_REMOVED. The CAS `WHERE status = from AND role = 'USER'` re-checks the role inside the transaction.
- DISMISS never reads the target, so it works when the target was deleted.
- Sibling reports against the same target are left open.
- `PATCH /admin/users/:id` is the only way to reactivate (API only). Same self/admin rules. An unchanged status returns 200 without writing. Each change logs `"Admin changed user status" {adminId, userId, from, to}`.
- Reporter identity and details appear only in admin DTOs and on `/admin`. Details render as React text.

## API changes (for OpenAPI #18, Haoran)

All three are admin-only: 401 UNAUTHENTICATED, 403 FORBIDDEN, 429 RATE_LIMITED (120 per 10 min per admin), 500 INTERNAL_ERROR, and `Cache-Control: no-store` on every response.
- `GET /api/v1/admin/reports` → 200 `{ data: [{ id, targetType, targetId, target: { label|null, removed }, reason, details, reporter: { id, name }, createdAt }] }`, OPEN only, newest first.
- `PATCH /api/v1/admin/reports/:id` body `{ action: "DISMISS"|"REMOVE_ACTIVITY"|"SUSPEND_USER" }` (strict, ≤ 1 KB, JSON) → 200 `{ data: { id, status: "DISMISSED"|"ACTIONED", action, resolvedById } }`. 400 VALIDATION_ERROR (including action vs target type, `fields.action`); 403 (self or admin target); 404 (unknown or malformed id); 409 INVALID_STATE / TARGET_REMOVED / CONCURRENT_UPDATE.
- `PATCH /api/v1/admin/users/:id` body `{ status: "ACTIVE"|"SUSPENDED" }` → 200 `{ data: { id, status } }`. 400, 403 (self or another admin), 404, 409 CONCURRENT_UPDATE.

## Integration requirements (when #1 lands)

- Replace the body of `getAdminStore()` in `src/lib/services/admin-store.ts` with the commented binding there. It needs an interactive `$transaction` with `isolationLevel`, CAS through `updateMany(...).count === 1`, explicit `select`s, and batched label lookups (no FK on `Report.targetId`). No schema change is needed.
- Verify that Prisma 7 with `@prisma/adapter-pg` reports serialization failures as **P2034** inside interactive transactions. If it doesn't, conflicts become 500s (still fail closed, with no partial write).
- Every other writer of `Activity.status` (#8/#9 cancel, edit, complete) must also run Serializable, or removal is not isolated against it.
- Add **real-database** tests: two admins on one report, remove vs approve-last-spot, suspend vs sign-in. The fakes emulate CAS and rollback but can't prove isolation.
- Turn on `E2E_DATABASE=1` for `e2e/admin.spec.ts` once seed #20 provides `admin@`, `student@` and `reported@northeastern.edu` (password from `E2E_PASSWORD`, the seed account password) plus an open activity report and an open user report. Adjust the seed names if they differ.

## Known gaps / not done

- A non-admin gets a 403 **view** with HTTP status 200 (security-reviewer low). A real 403 would need Next's `forbidden()` with `experimental.authInterrupts` in `next.config.ts`, a shared file, so it was left for a decision.
- No `/admin` link in TopNav (Haoran's file). The admin header from the mockup (name + avatar) is not built; the page uses the plain app shell.
- Small change outside T10's own folders: added a `danger-soft` variant to `src/components/ui/Button.tsx` (Sijia-owned) for the mockup's soft red buttons.
- The new `src/lib/api/read-json.ts` (Sijia-owned `lib/api`) can replace the inline JSON parsing in other routes later. Those routes were not refactored (out of scope).
- `.playwright-mcp/` snapshot files remain in the worktree (git-ignored).
