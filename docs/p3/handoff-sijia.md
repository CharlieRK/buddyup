# BuddyUp P3: Sijia's task guide (Dec 1 – Dec 9)

For: Sijia Chen (@Sijia711) · From: Haoran (@CharlieRK) · Written: Tue Dec 1, 2026 · **Due: Wed Dec 9** (your last working day)

> **Update, Dec 3 (#51):** the project is due Dec 16, but you can't work after Dec 9, so every
> task here, including your part of the deliverables (T15), is now due **Wed Dec 9**. The per-task
> dates below are the original plan; anything later than Dec 9 moves up to Dec 9 at the latest.

This file is everything you own for P3, in the order to do it. You can read it yourself or give
it to Claude Code. Each task has a **Claude Code prompt** you can paste as is.

---

## 0. How to use this file

**Reading it yourself:** sections 1–5 explain the state of the project, what's yours, and how we
avoid stepping on each other. Section 6 has one block per task.

**Giving it to Claude Code:** save this file as `docs/p3/handoff-sijia.md` in your clone, start
`claude` in the repo, and paste the **master prompt** below. Then, for each task, Claude follows
that task's prompt. You approve each plan before it writes code.

### Master prompt (paste this first in a new Claude Code session)

```text
You are helping me (Sijia, GitHub @Sijia711) finish my part of BuddyUp for CS6983 Project 3.

Read these files first, in this order, before doing anything else:
1. AGENTS.md (the rulebook; it wins any conflict)
2. CLAUDE.md (if it exists on the current branch)
3. docs/p3/handoff-sijia.md (my task guide; sections 3 and 5 are binding coordination rules)

Then figure out where I am:
- Run `git status`, `git branch -a`, `git log --oneline -15 origin/main`, and `gh pr list --state all`.
- Compare with the task table in section 2 of the handoff file and tell me which tasks look done,
  in progress, or not started, with the evidence (branch, PR, or commit).
- Suggest the next task to work on and wait for me to confirm.

For the task I confirm, follow its "Claude Code prompt" in section 6 of the handoff file exactly.
Rules that always apply:
- One task (one issue) at a time. Use /clear between tasks.
- Explore read-only first, then show a plan (acceptance criteria → files → tests) and WAIT for my approval.
- TDD: write failing tests, run them, and commit them BEFORE any implementation
  (`test(<scope>): add failing tests for <feature> (#<issue>)`), then implement and commit separately.
- Never: add a dependency, open or print .env, push, open a PR, force-push, or edit files that
  section 3 says belong to Haoran — without asking me first.
- Verify with one command: `npm test && npx tsc --noEmit && npm run lint`
  (plus `npm run test:e2e` for P0 stories with UI, once the database exists).
- End every task with a report: each acceptance criterion → the test that covers it → done/partial/not done,
  plus anything stubbed or left for another issue.
```

---

## 1. Where the project stands (Dec 1)

- **Nothing is merged to `main` yet.** `main` is still the HW3 scaffold.
- **PR [#29](https://github.com/CharlieRK/buddyup/pull/29)** (P3 proposal, AGENTS.md v3, setup files)
  is open and waiting for **your review**. Everything else builds on it.
- **Your branch `feat/auth-hw4`** (HW4) has: `CLAUDE.md`, `.claude/settings.json`, the sign-up Zod
  schema (`src/lib/validation/auth.ts`), and bcrypt helpers (`src/lib/auth/password*.ts`), with
  36 passing tests. No PR yet. It was branched from #29's branch.
- **Haoran's branch `chore/23-fix-issue-skill`** has the `/fix-issue` skill v1. No PR yet.
- Not started: database (#1), CI (#2), Vercel (#3), all routes and pages.
- Scope: MVP is **PC web + mobile web** (one responsive Next.js app). The Expo mobile app
  (#30–#34) is a stretch goal Haoran does alone. **You don't touch `mobile/`.**
- The professor-approval post is in Slack #projects (sent before the Dec 1 deadline).

---

## 2. Your tasks at a glance

Order matters: earlier tasks unblock later ones. "Day" is a target, not a hard rule.

| # | Task | Issue | Pts | Depends on | Target day |
|---|---|---|---|---|---|
| T0 | Review and approve PR #29 | — | — | — | Tue Dec 1 |
| T1 | Rebase `feat/auth-hw4` and open its PR | Part of #4, #21 | — | T0 merged | Tue Dec 1 |
| T2 | Foundation PR: error/response helpers, session stub, design tokens, `Button`/`Field` | Part of #4 | — | T1 | Tue Dec 1 |
| T3 | CI pipeline (stages 1–5 now, 6–8 later) | #2 | 3 | T0 | Tue Dec 1 – Wed Dec 2 |
| T4 | Sign-up API + page with Auth.js | #4 | 3 | T2, Haoran's #1 | Wed Dec 2 |
| T5 | Log in / log out, sessions, route protection | #5 | 2 | T4 | Wed Dec 2 – Thu Dec 3 |
| T6 | Request to join / withdraw + My activities | #10 | 3 | T5, Haoran's #7 | Thu Dec 3 |
| T7 | Approve / decline + Manage requests page | #11 | 3 | T6 | Fri Dec 4 |
| T8 | `.mcp.json` + `security-reviewer` / `test-writer` sub-agents | #24 | 2 | T1 | Fri Dec 4 |
| T9 | Report an activity or user | #16 | 2 | T5 | Sat Dec 5 |
| T10 | Admin moderation dashboard (in a **git worktree**) | #17 (+ #25) | 5 | T9 | Sat Dec 5 |
| T11 | Security gates in CI + `docs/security.md` (OWASP) | #19 | 2 | T3 | Sun Dec 6 |
| T12 | `/create-pr` skill v1 → v2 | Part of #23 | 1 | T1 | Sun Dec 6 |
| T13 | Profile setup and editing | #6 | 2 | T5 | Sun Dec 6 (cut first if late) |
| T14 | Review Haoran's PRs (C.L.E.A.R.) | #25 | — | ongoing | every day |
| T15 | Blog post, sprint docs, standups, reflection | Part of #28 | — | — | Mon Dec 7 |

**If time runs out, cut in this order:** T13 (profile) → T12 v2 commit → stats cards in T10.
Never cut T3, T4–T7, T10, T11, T14, T15: they carry the P3 points.

**Please assign these issues to yourself on GitHub** (#2, #4, #5, #6, #10, #11, #16, #17, #19, #24,
and #23/#25/#28 shared) so the board matches.

---

## 3. Coordination with Haoran (binding)

We're both about to create the same shared files. To avoid merge conflicts, each shared file has
**one owner**. If you need something in a file you don't own, ask in Slack or wait for the PR.

### 3.1 File ownership

| Area / files | Owner | Lands in |
|---|---|---|
| `src/lib/api/http-error.ts`, `src/lib/api/responses.ts` | **Sijia** | T2 |
| `src/lib/auth/**` (session, password, rate limit, Auth.js config), `src/auth.ts`, `src/app/api/auth/**` | **Sijia** | T1, T2, T4, T5 |
| Design tokens + fonts in `src/app/globals.css` and `src/app/layout.tsx` | **Sijia** | T2 |
| `src/components/ui/Button.tsx`, `src/components/ui/Field.tsx` | **Sijia** | T2 |
| `src/components/auth/**`, `(auth)/login`, `(auth)/signup` | **Sijia** | T4, T5 |
| `src/lib/services/join-requests.ts`, `src/app/api/v1/activities/[id]/requests/**`, `src/app/api/v1/requests/**`, `(main)/me/activities`, `(main)/activities/[id]/requests` | **Sijia** | T6, T7 |
| `src/lib/services/reports.ts`, `src/app/api/v1/reports/**`, `src/app/admin/**`, `src/app/api/v1/admin/**` | **Sijia** | T9, T10 |
| `src/lib/services/users.ts`, `src/app/api/v1/users/**`, `(main)/profile` | **Sijia** | T13 |
| `.github/workflows/**`, `docs/security.md`, `.mcp.json`, `.claude/agents/**`, `.claude/skills/create-pr/**` | **Sijia** | T3, T8, T11, T12 |
| `src/lib/db.ts`, `prisma/schema.prisma`, `prisma/migrations/**`, seed script | **Haoran** | #1, #20 |
| `src/lib/constants/categories.ts`, `src/lib/services/activities.ts`, `src/app/api/v1/activities/route.ts` and `[id]/route.ts` | **Haoran** | #7, #8, #9 |
| Other `components/ui/*` (Chip, SegmentedControl, Avatar, Toast), `components/layout/*` (TopNav), `components/activities/*`, `(main)/layout.tsx`, `/explore`, `/activities/new`, `/activities/[id]` page | **Haoran** | #7, #8, #9 |
| `CLAUDE.md` @imports, `.claude/settings.json` **hooks** section, `.claude/skills/fix-issue/**`, `README.md`, OpenAPI spec | **Haoran** | #21, #22, #23, #27, #18 |

Notes:
- **Schema changes:** if you need a column or enum the schema doesn't have, ask Haoran. Don't edit
  `prisma/schema.prisma` or migrations yourself.
- **`.claude/settings.json`**: you created it (permissions). Haoran will add a `hooks` section on top
  after T1 merges. Don't rewrite his part; add permissions only.
- **Activity detail page (`/activities/[id]`) is Haoran's.** You build `JoinRequestButton` (T6) and
  `ReportButton` (T9) as standalone client components; Haoran renders them on the page (or you add
  the one-line import in your PR after telling him).
- **OpenAPI (#18) is Haoran's**, but AGENTS.md requires every new endpoint to be documented in the
  same PR. Until the spec file exists, add a short "API changes" section to your PR body listing
  method, path, request body, and responses, so he can copy it into the spec.

### 3.2 Contracts (so our code fits together)

Use these exact shapes. They follow AGENTS.md §2.3.

```ts
// src/lib/api/http-error.ts
export class HttpError extends Error {
  constructor(
    public readonly status: 400 | 401 | 403 | 404 | 409 | 429 | 500,
    public readonly code: string,          // e.g. "VALIDATION_ERROR", "UNAUTHENTICATED"
    message: string,
    public readonly fields?: Record<string, string[]>,
  ) { super(message); }
}

// src/lib/api/responses.ts
export function ok<T>(data: T): Response;            // 200 { data }
export function created<T>(data: T): Response;       // 201 { data }
export function errorResponse(error: unknown): Response;
//  HttpError  -> its status, { error: { code, message, fields? } }
//  ZodError   -> 400, code "VALIDATION_ERROR", fields from z.flattenError(error).fieldErrors
//  anything else -> 500, code "INTERNAL_ERROR", generic message (log server-side, never leak details)

// src/lib/auth/session.ts
export type CurrentUser = { id: string; name: string; email: string; role: "USER" | "ADMIN" };
export async function getCurrentUser(): Promise<CurrentUser | null>;
export async function requireUser(): Promise<CurrentUser>;   // throws HttpError(401, "UNAUTHENTICATED", ...)
export async function requireAdmin(): Promise<CurrentUser>;  // 401 if signed out, HttpError(403, "FORBIDDEN", ...) if not admin
```

Error codes we both use: `VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403),
`NOT_FOUND` (404), `EMAIL_TAKEN` / `DUPLICATE_REQUEST` / `ACTIVITY_FULL` / `ALREADY_REPORTED` /
`INVALID_STATE` (409), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500).

Route handler shape (every route):

```ts
export async function POST(request: Request, { params }: RouteContext<"/api/v1/...">) {
  try {
    const user = await requireUser();                       // auth FIRST
    const input = someSchema.parse(await request.json());   // then validate
    const result = await someService(user, input);          // rules live in the service
    return created(result);
  } catch (error) {
    return errorResponse(error);
  }
}
```

### 3.3 What you wait for from Haoran

| You need | From | Until then |
|---|---|---|
| `src/lib/db.ts` + first migration on Neon, dev `DATABASE_URL` sent to you privately | #1 (Haoran, Dec 1–2) | Code against `@/lib/db` and mock it with `vi.mock` (AGENTS.md §2.2). E2E waits. |
| Activities exist (create API, `activities` service) | #7 (Haoran, Dec 2–3) | In T6 tests, mock the activity rows. |
| Detail page to host your buttons | #9 (Haoran) | Build the buttons as standalone components with their own tests. |
| An admin account | #20 seed (Haoran) | Make yourself admin locally with `npx prisma studio` (set `role` to `ADMIN`). |
| Vercel preview URL for CI stage 8 | #3 (Haoran) | Leave stage 8 as a documented Vercel status check. |

---

## 4. One-time setup on your Mac

1. Follow `docs/setup.md` (Node 24 via fnm, `npm install`, `npx playwright install`).
2. Install and log in to the GitHub CLI (Claude Code uses `gh issue view`):
   ```bash
   brew install gh
   gh auth login
   ```
3. After a fresh clone or checkout, generate the types that git ignores:
   ```bash
   npx next typegen
   npm run db:generate
   ```
   (`tsc` fails with "Cannot find name 'LayoutProps'" until `next typegen` runs.)
4. Put `DATABASE_URL` and `AUTH_SECRET` in `.env` once Haoran sends the database URL. Generate your own
   `AUTH_SECRET` with `openssl rand -base64 32`. Never paste `.env` into Claude Code or Slack channels.

---

## 5. Rules for every task (short version of AGENTS.md)

- **Branch per issue** from up-to-date `main`: `feature/<n>-<desc>`, `chore/<n>-<desc>`, `docs/<n>-<desc>`.
- **TDD commits, in order:** `test(...)` (failing tests only) → `feat(...)` → optional `refactor(...)`.
  Graders read the git history; red tests must be committed before implementation.
- **Tests named after acceptance criteria:** `it("rejects a duplicate email (US-01 AC4)")`.
- **Every route test file** has a "returns 401 when not signed in" case. Route tests start with
  `// @vitest-environment node`.
- **Ask before adding a dependency.** Expected new ones in your tasks: `next-auth` (T4),
  `@vitest/coverage-v8` (T3). Tell Haoran in Slack when you add them.
- **UI:** design tokens only (`bg-surface`, `text-primary-ink`…), no hex values, no `text-white`,
  no Tailwind default palette. Visible labels, errors linked with `aria-describedby`, 44×44px touch
  targets, works at 360px width.
- **PR:** title like the main commit; body starts with `Closes #<n>` (or `Part of #<n>`), includes
  the AC checklist, how it was tested, screenshots for UI, an **AI disclosure** section, and an
  "API changes" section if you added endpoints. Request review from @CharlieRK. Squash-merge after approval.
- **Verify** in one command: `npm test && npx tsc --noEmit && npm run lint`.

---

## 6. Tasks

### T0 — Review and approve PR #29 (you, no Claude needed)

Open [PR #29](https://github.com/CharlieRK/buddyup/pull/29). It contains the P3 proposal,
AGENTS.md v3 (Auth.js, Claude Code config allowed, Dec 8 timeline), `docs/setup.md`, `.nvmrc`,
`.gitattributes`, and `.env.example`. Leave a short review comment (this counts as review evidence)
and **Approve**. Haoran squash-merges it.

---

### T1 — Rebase `feat/auth-hw4` and open its PR

**Why:** your HW4 work (schema, password helpers, `CLAUDE.md`, permissions) is the base for all
auth work. It must land on `main` first.

**Claude Code prompt:**

```text
Task T1 from docs/p3/handoff-sijia.md: get my branch feat/auth-hw4 onto the new main and open a PR.

Context: feat/auth-hw4 was branched from the PR #29 branch (claude/confident-meitner-d4btek).
PR #29 has now been squash-merged into main, so my branch still contains the old, unsquashed #29
commits. The last of those commits on my branch is 0c571f3 ("docs: make the Expo mobile app a
stretch goal"). My own commits start after it.

Steps:
1. git fetch origin. Confirm origin/main contains PR #29 (docs/p3/proposal.md and docs/setup.md exist on it).
   If not, stop and tell me.
2. Show me `git log --oneline origin/main..feat/auth-hw4` and point out which commits are mine.
3. Propose this command and wait for my OK:
   git rebase --onto origin/main 0c571f3 feat/auth-hw4
   If there are conflicts, stop and show them to me; don't resolve them on your own.
4. After the rebase: npx next typegen, then run `npm test && npx tsc --noEmit && npm run lint`.
5. Check CLAUDE.md against the merged AGENTS.md v3. If they now disagree (for example, the
   "Current state" section lists things that changed), show me the differences; fix only with my OK
   in a separate commit `docs(claude): sync CLAUDE.md with AGENTS.md v3 (#21)`.
6. Ask me before pushing. Push with: git push --force-with-lease origin feat/auth-hw4
   (it's my own branch, so force-with-lease is fine).
7. Draft the PR, show it to me, and open it only after I approve:
   - Title: feat(auth): add sign-up schema and password helpers (#4)
   - Body starts with: Part of #4, Part of #21
   - Sections: Summary (schema, bcrypt helpers + 72-byte policy, CLAUDE.md from /init, .claude/settings.json
     permissions, HW4 evidence), AC checklist for #4 with the two AC this PR covers checked
     (domain restriction, password ≥ 8 + bcrypt hashing) and the rest unchecked, How tested
     (test counts), AI disclosure (Claude Code wrote code/tests under my review; TDD red commits first).
   - Reviewer: CharlieRK
```

---

### T2 — Foundation PR (shared building blocks)

**Why:** both of us need the same error helpers, session functions, tokens, and form controls.
You build them first so Haoran's #7 can reuse them (see section 3.1).

**Claude Code prompt:**

```text
Task T2 from docs/p3/handoff-sijia.md: the shared foundation, as one small PR "Part of #4".
Read sections 3.1 and 3.2 of the handoff file first: the contracts there are binding.

Branch: feature/4-foundation from up-to-date main (after T1 merged; if T1 isn't merged yet, ask me
whether to branch from feat/auth-hw4 instead).

Scope (nothing else):
1. src/lib/api/http-error.ts: HttpError class exactly as in section 3.2.
2. src/lib/api/responses.ts: ok(), created(), errorResponse() as in section 3.2. ZodError → 400
   VALIDATION_ERROR with fields from z.flattenError(error).fieldErrors. Unknown errors → 500
   INTERNAL_ERROR with a generic message; never include the original error text in the response.
3. src/lib/auth/session.ts: typed stub of getCurrentUser(), requireUser(), requireAdmin() with
   the CurrentUser type from section 3.2. Mark it `// TODO(#5): replace with Auth.js session`.
   It must behave like real auth (AGENTS.md §2.2): getCurrentUser() returns null when there is
   no session; requireUser() throws HttpError(401, "UNAUTHENTICATED"); requireAdmin() throws 401
   when signed out and HttpError(403, "FORBIDDEN") for non-admins. Never hard-code a signed-in user.
4. Design tokens: replace the create-next-app styles in src/app/globals.css with the tokens in
   AGENTS.md §5.2 (light under :root, dark under @media (prefers-color-scheme: dark), exposed through
   @theme inline so classes like bg-surface, text-muted, border-line, bg-primary, text-primary-ink work).
   Read node_modules/next/dist/docs for next/font before editing layout.tsx: replace Geist with
   Bricolage Grotesque (700/800, headings) and Atkinson Hyperlegible (400/700, body). Set
   metadata title "BuddyUp". Don't touch src/app/page.tsx.
5. src/components/ui/Button.tsx: variants primary (bg-primary text-primary-ink), secondary, danger;
   rounded-xl; min height 44px; visible focus-visible ring; supports disabled and a loading state
   (aria-busy). src/components/ui/Field.tsx: visible <label>, input, optional hint, and error text
   linked with aria-describedby and aria-invalid; error has role="alert" or is announced.

TDD:
- Red: tests for responses.ts (each mapping, including that a 500 doesn't leak the message),
  session.ts (null without session, 401, 403), Button (role, disabled, loading), Field (label
  association, error linked by aria-describedby). Run them, confirm they fail, commit:
  test(foundation): add failing tests for API helpers, session stub, Button and Field (#4)
- Green: implement, commit: feat(foundation): add API helpers, session stub, tokens, Button and Field (#4)
- Use getByRole/getByLabelText and user-event, per AGENTS.md §4.2.

Verify: npm test && npx tsc --noEmit && npm run lint.
Then draft the PR (title like the feat commit, body "Part of #4", mention it unblocks #7 and #5,
AI disclosure, screenshot of a Button and Field in light and dark mode if you can produce one).
Ask me before pushing or opening the PR. Tell me to post in Slack so Haoran pulls it before #7.
```

---

### T3 — CI pipeline (#2)

**Why:** P3 requires 8 CI/CD stages, and branch protection needs check names.

**Plan:** stages 1–5 now; 6 (E2E) once #1 has migrations; 7 (security) in T11; 8 (preview deploy)
is Vercel's GitHub status check from Haoran's #3.

**Claude Code prompt:**

```text
Task T3 from docs/p3/handoff-sijia.md: issue #2, the GitHub Actions CI pipeline.
Read the issue with `gh issue view 2` first.

Branch: chore/2-ci-pipeline from up-to-date main.

Build .github/workflows/ci.yml, triggered on pull_request and push to main, with these jobs in order
(use `needs:` so a failure stops later stages):
1. install: actions/checkout, actions/setup-node with node-version-file: .nvmrc and npm cache, npm ci.
2. lint: npm run lint.
3. typecheck: npx next typegen && npm run db:generate && npx tsc --noEmit.
   Add a "typecheck" script to package.json that runs the same thing, and use it.
4. test: unit + integration with coverage. Coverage needs @vitest/coverage-v8, which is NOT installed:
   ask me before adding it (pin it to the same major as vitest 5). Add a coverage threshold of
   70% lines in vitest.config.mts and upload the coverage report as an artifact.
5. build: npm run build with a dummy AUTH_SECRET env and a dummy DATABASE_URL (no real secrets).
6. e2e: Playwright desktop + mobile projects against a Postgres service container
   (postgres image, pinned major), DATABASE_URL pointing at it, `npx prisma migrate deploy`, then
   `npx playwright install --with-deps chromium` and `npm run test:e2e -- --trace off`.
   If prisma/migrations doesn't exist yet on main, make this job skip cleanly
   (if: hashFiles('prisma/migrations/**') != '') and say so in the PR.
7. security: leave a placeholder job comment "added in #19" (don't implement it here).
8. preview deploy: document in the workflow header and PR that stage 8 is the Vercel GitHub
   integration's status check (issue #3, Haoran). Don't add Vercel tokens.

Also:
- Use concurrency to cancel superseded runs on the same branch.
- Pin every third-party action to a major version tag.
- No secrets in the file. Upload the Playwright report as an artifact on failure.
- Add a CI status badge line to the PR description for Haoran to paste into README (#27 is his).
- Update docs/setup.md section 4 to mention `npm run typecheck`.

This is config, so there are no Vitest tests to write first. Instead, prove it works:
push the branch (ask me first), let the workflow run, and show me the run result with
`gh run list --branch chore/2-ci-pipeline` and `gh run view <id>`. Fix failures until green.

PR: title "ci: add multi-stage CI pipeline (#2)", body "Closes #2" only if all AC in the issue are met;
otherwise "Part of #2" and list what's left (e2e waiting for #1, security in #19, branch protection).
Tell me the exact job names so Haoran can mark them as required checks in the main branch ruleset.
AI disclosure section. Reviewer: CharlieRK.
```

---

### T4 — Sign-up API + page with Auth.js (#4)

**Why:** first P0 story; everything else needs users.

**Design decisions (already agreed):**
- Auth.js (`next-auth`) with the **Credentials provider** and **JWT session strategy**, no database
  adapter. 7-day `maxAge`, httpOnly / secure / sameSite=lax cookies (AGENTS.md §7).
- Sign-up is our own endpoint `POST /api/v1/auth/signup` (Auth.js has no sign-up). On success the
  client calls Auth.js `signIn("credentials", …)` and goes to `/profile` (profile setup).
- Duplicate email → 409 `EMAIL_TAKEN` with a field error on `email`.
- Rate limit: simple in-memory limiter per IP (e.g. 5 sign-ups / 15 min) in `src/lib/auth/rate-limit.ts`,
  429 `RATE_LIMITED`. Note in the code comment that it's per serverless instance (good enough for the demo).

**Claude Code prompt:**

```text
Task T4 from docs/p3/handoff-sijia.md: finish issue #4 (US-01 sign-up). Run `gh issue view 4`.
Already done and merged: src/lib/validation/auth.ts (signupSchema), src/lib/auth/password.ts
(hashPassword/verifyPassword), src/lib/api/*, src/lib/auth/session.ts stub (T1/T2). Reuse them.
Read the "Design decisions" list under T4 in the handoff file; they're agreed.

Branch: feature/4-signup from up-to-date main.

Step 0 (ask first): Auth.js is not installed. Check the current next-auth releases with
`npm view next-auth dist-tags` and `npm view next-auth peerDependencies` for the version that supports
Next 16.4 and React 19.3. Tell me which exact version you'd pin and why, and wait for my OK before
`npm install`. Read node_modules/next/dist/docs for route handlers before writing them.

Scope:
1. Auth.js config (src/auth.ts or src/lib/auth/auth-config.ts, following the library's docs for this
   version): Credentials provider whose authorize() looks the user up through a service, checks the
   password with verifyPassword(), and returns { id, name, email, role }. JWT strategy, maxAge 7 days,
   AUTH_SECRET from env. Route handler at src/app/api/auth/[...nextauth]/route.ts.
   (Login UI and suspended-user handling are T5; keep authorize() minimal but correct.)
2. src/lib/services/users.ts: createUser(input: SignupInput) → hashes password, creates the user via
   @/lib/db, throws HttpError(409, "EMAIL_TAKEN", ..., { email: ["An account with this email already exists."] })
   on duplicates (check first, and also map Prisma's unique-constraint error P2002 for races).
   Returns the user WITHOUT passwordHash.
3. POST /api/v1/auth/signup (src/app/api/v1/auth/signup/route.ts): rate limit → parse with
   signupSchema → createUser → 201 { data: { id, name, email } }. This route has no auth check
   because it's public; say so in a short comment.
4. src/lib/auth/rate-limit.ts as described in the design decisions.
5. Sign-up page src/app/(auth)/signup/page.tsx + src/components/auth/SignupForm.tsx ("use client"):
   matches docs/mockups/03-signup.png; fields name, email, password using Field and Button; validates
   on submit with the same signupSchema and shows errors under each field; shows server field errors
   (EMAIL_TAKEN) under the email field; on success calls signIn("credentials", { redirect: false, ... })
   then router.push("/profile"). Button text "Create account" (check the mockup). Link to /login.
6. .env.example: confirm AUTH_SECRET is documented; add any other variable the library needs.

TDD (separate commits, in this order):
- Red: tests for createUser (hashes, strips passwordHash, EMAIL_TAKEN), the route (201 shape,
  400 VALIDATION_ERROR with field errors, 409, 429 after the limit; mock @/lib/db with vi.mock;
  file starts with // @vitest-environment node), SignupForm (errors under fields, domain error text
  "Use your @northeastern.edu email address.", server error shown). Name tests after the AC
  ("... (US-01 AC2)"). Run, confirm they fail, commit: test(auth): add failing tests for sign-up API and form (#4)
- Green: implement, commit: feat(auth): add sign-up API and page with Auth.js (#4)
- Refactor if needed: refactor(auth): ... (#4)
- E2E e2e/signup.spec.ts (desktop + mobile): sign up with a new @northeastern.edu email → lands on
  /profile. Only runs once the database exists; if DATABASE_URL isn't set yet, write the spec, mark
  it in the report as "not run yet", and don't fake a pass.

Verify: npm test && npx tsc --noEmit && npm run lint (+ npm run test:e2e if the DB is ready).
Report each AC of #4 with its test. Draft the PR (Closes #4, AC checklist, screenshots desktop and
360px mobile, "API changes" section for POST /api/v1/auth/signup, AI disclosure). Ask before pushing.
```

---

### T5 — Log in / log out, sessions, route protection (#5)

**Design decisions:**
- Login page uses Auth.js `signIn("credentials")`; wrong email or password → always
  "Email or password is incorrect".
- **Suspended users:** only after the password is correct, show "This account is suspended. Contact
  the BuddyUp team." (needed by #17 AC4 without leaking which emails exist).
- `getCurrentUser()` reads the Auth.js session **and re-checks the user in the database** (exists and
  `ACTIVE`), so suspending someone ends their access right away.
- Protected pages: everything under `(main)` and `/admin` redirects to `/login` when signed out.
  Next 16 renamed `middleware.ts` to `proxy.ts`; check the local docs and pick either `proxy.ts` or a
  check in `(main)/layout.tsx` (Haoran owns that layout: if you need to add the check there, coordinate).
- API routes return 401 through `requireUser()` (already the pattern).

**Claude Code prompt:**

```text
Task T5 from docs/p3/handoff-sijia.md: issue #5 (US-02 log in / log out). Run `gh issue view 5`.
Read the T5 "Design decisions" in the handoff file; they're agreed. Builds on T4 (Auth.js is set up).

Branch: feature/5-login from up-to-date main.

Before coding, read node_modules/next/dist/docs on proxy (formerly middleware), redirects, and the
Cache Components rules (cacheComponents is enabled: reading cookies/session is dynamic). Tell me which
protection approach you recommend (proxy.ts vs. a check in the (main) layout) and why, and wait.

Scope:
1. authorize(): generic failure for unknown email or wrong password; for a correct password on a
   SUSPENDED user, fail with a distinguishable reason so the UI shows
   "This account is suspended. Contact the BuddyUp team." Rate-limit login attempts per IP + email
   with src/lib/auth/rate-limit.ts.
2. Replace the session stub in src/lib/auth/session.ts with the real implementation: read the Auth.js
   session, load the user from the DB, return null if missing or not ACTIVE. Keep the same exported
   API and CurrentUser type (section 3.2). Remove the TODO(#5).
3. Login page src/app/(auth)/login/page.tsx + src/components/auth/LoginForm.tsx matching
   docs/mockups/02-signin.png, using Field and Button. Link to /signup.
4. Log out: a small LogoutButton component (Haoran will place it in TopNav/profile) that calls
   signOut and redirects to "/".
5. Route protection for (main) pages and /admin as decided above.

TDD:
- Red: tests for authorize() (success, generic error for unknown email and wrong password,
  suspended message only with the correct password, rate limit), getCurrentUser() (null when no session,
  null when user is SUSPENDED or deleted, user when ACTIVE), LoginForm (generic error shown, fields
  labelled), and one route test proving a protected API returns 401 when signed out.
  Commit: test(auth): add failing tests for log in and sessions (#5)
- Green: feat(auth): add log in, log out, and protected routes (#5)
- E2E e2e/login.spec.ts: sign up → log out → log in → reach a protected page; signed-out visit to a
  protected page redirects to /login. Same rule as T4 if the DB isn't ready.

Verify, report every AC of #5 with its test, draft the PR (Closes #5, screenshots, AI disclosure),
ask before pushing. Tell me to post in Slack that the real session is live so Haoran can rely on it.
```

---

### T6 — Request to join / withdraw + My activities (#10)

**Design decisions:**
- Spots taken = 1 (host) + number of `APPROVED` requests.
- `POST /api/v1/activities/:id/requests` `{ message?: string ≤ 200 }`:
  404 if no activity; 403 `FORBIDDEN` if you're the host; 409 `ACTIVITY_FULL` if status is FULL or no
  spots; 409 `INVALID_STATE` if CANCELLED/COMPLETED; 409 `DUPLICATE_REQUEST` if a PENDING or APPROVED
  request exists. Because of the unique `(activityId, userId)` constraint, re-requesting after
  `WITHDRAWN` **reuses the row** (back to PENDING); after `DECLINED` it's 409 `DUPLICATE_REQUEST`.
- `PATCH /api/v1/requests/:id` `{ status: "WITHDRAWN" }` by the requester, only from PENDING.
  (T7 adds APPROVED/DECLINED to the same route.)
- My activities (`/me/activities`, mockup 07): Server Component reads through the service directly
  (allowed for reads), tabs for Requested (pending) and Joined (approved). A Hosting tab only if the
  mockup shows it; use Haoran's activities service for that list and ask him first.

**Claude Code prompt:**

```text
Task T6 from docs/p3/handoff-sijia.md: issue #10 (US-07 request to join and withdraw).
Run `gh issue view 10`. Read the T6 "Design decisions" in the handoff file; they're agreed.
Look at docs/mockups/05-activity-detail.png, 07-my-activities.png, and AGENTS.md §5.3
("Detail action button").

Branch: feature/10-join-requests from up-to-date main. Haoran's activities service (#7) should be on
main; if it isn't, mock activity rows in tests and tell me.

Scope:
1. src/lib/validation/join-requests.ts: createJoinRequestSchema ({ message?: string, trimmed, ≤ 200 })
   and updateJoinRequestSchema ({ status: enum WITHDRAWN | APPROVED | DECLINED }); T6 implements
   only WITHDRAWN, so reject APPROVED/DECLINED with 403 for now and leave a TODO(#11).
2. src/lib/services/join-requests.ts: requestToJoin(user, activityId, input), withdrawRequest(user, requestId),
   listMyRequests(user). Use a Prisma transaction where you read then write. All rules from the
   design decisions live here, not in routes or components.
3. Routes: POST src/app/api/v1/activities/[id]/requests/route.ts and PATCH src/app/api/v1/requests/[id]/route.ts.
   Thin: requireUser() first, then Zod, then the service, then ok()/created()/errorResponse().
   Use RouteContext / params as a Promise (Next 16).
4. src/components/activities/JoinRequestButton.tsx ("use client"): the viewer-state button from
   AGENTS.md §5.3 for non-hosts: "Request to join" → optional message (≤ 200, with a character counter)
   → "Send request" → toast "Request sent"; "Waiting for <host>" + "Withdraw request" → toast
   "Request withdrawn"; "You're in"; "Full" (disabled). Props: activityId, hostName, viewerState,
   requestId?. It doesn't fetch the activity itself. If the Toast component (Haoran's) isn't on main,
   ask me before creating one.
5. src/app/(main)/me/activities/page.tsx per the design decisions and mockup 07, with the empty
   state "Nothing here yet. Start one and others can join you." (or the mockup's copy).

TDD:
- Red: service tests for every rule (own activity 403, full 409, cancelled 409, duplicate 409,
  re-request after WITHDRAWN allowed, after DECLINED 409, withdraw only from PENDING and only by the
  requester), route tests (401 when signed out, 201/200 shapes, 400 message > 200, 404), and
  JoinRequestButton tests (each state, message limit, toasts). Names reference US-07 AC numbers.
  Commit: test(requests): add failing tests for request to join and withdraw (#10)
- Green: feat(requests): add request to join, withdraw, and My activities (#10)
- E2E e2e/join-request.spec.ts once the DB exists: user B requests to join user A's activity →
  sees "Waiting for …" → withdraws.

Verify, report each AC, draft the PR (Closes #10, "API changes" for both endpoints, screenshots,
AI disclosure), ask before pushing. In the report, tell me the one-line change Haoran needs on the
detail page to render JoinRequestButton.
```

---

### T7 — Approve / decline + Manage requests page (#11)

**Claude Code prompt:**

```text
Task T7 from docs/p3/handoff-sijia.md: issue #11 (US-08 approve or decline). Run `gh issue view 11`.
Builds on T6 (join-requests service and PATCH /api/v1/requests/:id). Mockup: docs/mockups/08-manage-requests.png.

Branch: feature/11-approve-requests from up-to-date main.

Rules (server-side, in src/lib/services/join-requests.ts):
- Only the activity's host can approve or decline (403 otherwise); only from PENDING (409 INVALID_STATE).
- Approve in ONE Prisma transaction: re-read the activity and count APPROVED requests; spots taken =
  1 + approved. If taken >= capacity → 409 ACTIVITY_FULL. Otherwise set APPROVED, and if taken + 1 ==
  capacity set the activity status to FULL in the same transaction (AGENTS.md §7: transaction when
  reading then writing).
- Decline sets DECLINED (no capacity change).
- listRequestsForHost(user, activityId): 403 for non-hosts; returns pending requests with the
  requester's profile summary (name, major, gradYear, interests — never email or passwordHash) and message.

Scope:
1. Extend updateJoinRequestSchema handling and the PATCH route for APPROVED/DECLINED; remove the TODO(#11).
2. GET src/app/api/v1/activities/[id]/requests/route.ts (host only).
3. Page src/app/(main)/activities/[id]/requests/page.tsx per mockup 08: list of requester rows with
   profile summary, message, and Approve / Decline buttons (client component), toasts "Request approved" /
   "Request declined", spots counter that updates after each action, empty state when no pending requests.

TDD:
- Red: service tests (host-only, PENDING-only, full blocks approve, last spot sets FULL, decline),
  a concurrency-minded test that the capacity check reads inside the transaction (mock $transaction),
  route tests (401, 403 non-host, 200 shape, no email in the response), page/component tests.
  Commit: test(requests): add failing tests for approve and decline (#11)
- Green: feat(requests): add approve, decline, and manage requests page (#11)
- E2E e2e/manage-requests.spec.ts once the DB exists: host approves B's request → B shows as a member;
  with capacity 2, after one approval the activity shows "Full".

Verify, report each AC, draft the PR (Closes #11, API changes, screenshots, AI disclosure), ask before pushing.
```

---

### T8 — `.mcp.json` + sub-agents (#24)

**Claude Code prompt:**

```text
Task T8 from docs/p3/handoff-sijia.md: issue #24. Run `gh issue view 24`.

Branch: chore/24-mcp-and-agents from up-to-date main.

1. .mcp.json at the repo root (project scope, committed) with:
   - "github": the GitHub MCP server. Use the remote HTTP server, with the token taken from an
     environment variable through Claude Code's ${VAR} expansion (e.g. ${GITHUB_PAT}). Never commit a token.
   - "playwright": the Playwright MCP server run with npx, pinned to an exact version. Look up the
     current version with `npm view @playwright/mcp version` and tell me before pinning.
   Check the current Claude Code docs for the .mcp.json format before writing it; show me the file
   and wait for my OK.
2. docs/setup.md: add a short "MCP servers" section: how to create a fine-grained GitHub token
   (issues + pull requests read/write on CharlieRK/buddyup only), `export GITHUB_PAT=...` in the shell
   profile, and that Claude Code asks to approve project MCP servers on first run.
3. .claude/agents/security-reviewer.md (frontmatter: name, description, tools: Read, Grep, Glob, Bash;
   the instructions say to use Bash only for git diff / git log): reviews the current branch's diff against docs/security.md
   (OWASP Top 10, created in #19; until it exists, use AGENTS.md §7 Security requirements) and
   reports findings as a table: severity, file:line, issue, fix. Read-only: it never edits files.
   Its output is meant to be pasted as a PR comment.
4. .claude/agents/test-writer.md (tools: Read, Grep, Glob, Edit, Write, Bash; the instructions say to
   use Bash only for gh issue view and npx vitest):
   given an issue number, reads the AC with gh issue view, writes failing tests named after the AC
   following AGENTS.md §4, runs them to confirm they fail, and stops. It never writes implementation.
5. Evidence: tell me exactly which screenshots to take (GitHub MCP reading an issue, Playwright MCP
   opening localhost:3000 at 360px, each sub-agent running) and save them under docs/p3/evidence/
   with the names you suggest.

No Vitest tests apply here; instead demonstrate each piece working in this session.
Commit: chore(claude): add MCP servers and security-reviewer / test-writer sub-agents (#24)
PR: Closes #24 only after at least 2 PRs carry a security-reviewer comment; until then "Part of #24".
Ask before pushing.
```

**After this task:** on every PR from now on (yours and Haoran's), run the `security-reviewer`
sub-agent and paste its output as a PR comment. #24 needs at least two.

---

### T9 — Report an activity or user (#16)

**Claude Code prompt:**

```text
Task T9 from docs/p3/handoff-sijia.md: issue #16 (US-12 reporting). Run `gh issue view 16`.

Branch: feature/16-reports from up-to-date main.

Rules (src/lib/services/reports.ts):
- createReport(user, { targetType: ACTIVITY | USER, targetId, reason: SPAM | HARASSMENT | UNSAFE | OTHER,
  details?: string ≤ 500 }). 404 if the target doesn't exist; 403 if reporting yourself or your own
  activity; 409 ALREADY_REPORTED on a duplicate (the schema has a unique (reporterId, targetType, targetId);
  check first and also map Prisma P2002).
- Schema in src/lib/validation/reports.ts.

Scope:
1. POST src/app/api/v1/reports/route.ts (requireUser first).
2. src/components/reports/ReportButton.tsx ("use client"): "Report" text button → accessible dialog
   (focus trapped, Escape closes, labelled) with reason radio group, optional details (≤ 500 with counter),
   "Send report" → confirmation toast "Report sent" (or the copy in the mockup). Props: targetType,
   targetId. It will be placed on Haoran's activity detail page and on the profile page (T13).

TDD:
- Red: service tests (each rule), route tests (401, 201, 400, 404, 409), ReportButton tests
  (keyboard use, reason required, confirmation). Names reference US-12 AC numbers.
  Commit: test(reports): add failing tests for reporting (#16)
- Green: feat(reports): add reporting for activities and users (#16)

Verify, report, draft the PR (Closes #16, API changes, screenshots, AI disclosure). Ask before pushing.
Tell me the one-line change Haoran needs on the detail page.
```

---

### T10 — Admin moderation dashboard (#17), built in a git worktree (#25)

**Why the worktree:** #25 needs "two features built in parallel `git worktree`s". You build #17 in
a worktree while your main checkout stays on another branch (e.g. T11 or a review). Take a
screenshot of `git worktree list` and of the two Claude Code sessions side by side.

**Before you start (in a terminal, not Claude):**

```bash
git fetch origin
git worktree add ../buddyup-admin -b feature/17-admin-dashboard origin/main
cd ../buddyup-admin
npm install
npx next typegen && npm run db:generate
cp ../buddyup/.env .env
claude
```

**Claude Code prompt (in the worktree session):**

```text
Task T10 from docs/p3/handoff-sijia.md: issue #17 (US-13 admin dashboard). Run `gh issue view 17`.
I'm in a git worktree (../buddyup-admin) on branch feature/17-admin-dashboard; don't switch branches.
Mockup: docs/mockups/10-admin.png. Builds on T5 (requireAdmin, suspended handling) and T9 (reports).

Rules (src/lib/services/admin.ts or extend reports.ts):
- Every function takes the CurrentUser and calls nothing unless role is ADMIN (routes use requireAdmin();
  non-admins get 403, signed-out 401).
- listOpenReports(): target (activity title or user name), reason, details, reporter name, date; newest first.
- resolveReport(admin, reportId, { action: DISMISS | REMOVE_ACTIVITY | SUSPEND_USER }) in ONE transaction:
  DISMISS → report DISMISSED; REMOVE_ACTIVITY → activity status CANCELLED (soft delete, keeps history)
  and report ACTIONED; SUSPEND_USER → target user (or activity host) status SUSPENDED and report ACTIONED.
  Always set resolvedById. 409 INVALID_STATE if the report isn't OPEN; 400 if the action doesn't fit the
  target type.
- setUserStatus(admin, userId, { status: ACTIVE | SUSPENDED }); an admin can't suspend themselves.
- getStats(): total users, activities created in the last 7 days, open reports.

Scope:
1. Routes: GET src/app/api/v1/admin/reports/route.ts, PATCH src/app/api/v1/admin/reports/[id]/route.ts,
   PATCH src/app/api/v1/admin/users/[id]/route.ts (thin, requireAdmin first, Zod schemas in
   src/lib/validation/admin.ts).
2. Page src/app/admin/page.tsx per mockup 10: stats cards, open reports table/list (cards on mobile),
   action buttons with a confirm step for remove/suspend, toasts. Non-admins see a 403 page (use the
   approach from T5's route protection plus a role check).
3. Suspended users already can't log in (T5); add a test here proving a just-suspended user's existing
   session stops working (getCurrentUser returns null).

TDD:
- Red: service tests for every action and state rule, route tests (401, 403, 200 shapes),
  page tests (403 for non-admin, actions call the API). Names reference US-13 AC numbers.
  Commit: test(admin): add failing tests for admin moderation (#17)
- Green: feat(admin): add admin moderation dashboard (#17)
- E2E e2e/admin.spec.ts once the DB exists: admin dismisses one report and suspends a user; that
  user's next request is redirected to /login.

Verify, report, draft the PR (Closes #17, mention it was built in a worktree for #25, API changes,
screenshots desktop + 360px, AI disclosure). Ask before pushing.
```

**Clean up after the PR merges:** `git worktree remove ../buddyup-admin`.

---

### T11 — Security gates + `docs/security.md` (#19)

**Claude Code prompt:**

```text
Task T11 from docs/p3/handoff-sijia.md: issue #19 (4+ security gates). Run `gh issue view 19`.
Builds on T3's .github/workflows/ci.yml (stage 7 placeholder).

Branch: chore/19-security-gates from up-to-date main.

1. docs/security.md: BuddyUp's take on each OWASP Top 10 category — the risk in our app, the control
   we use (with file paths, e.g. requireUser() in src/lib/auth/session.ts, Zod schemas, bcrypt cost 10,
   72-byte password cap, rate limits, no raw SQL, httpOnly cookies, no secrets in the repo), and the
   gap if any. Keep it factual: only claim controls that exist in the code on main; list missing ones as gaps.
   Haoran will import it in CLAUDE.md (#21); tell me to ping him.
2. Replace the stage 7 placeholder in ci.yml with a security job (or jobs) that runs on every PR:
   a. Gitleaks secret scan (gitleaks GitHub action, pinned; full history fetch).
   b. npm audit --audit-level=high (fails on high/critical).
   c. CodeQL analysis for javascript-typescript (github/codeql-action init/analyze, pinned major),
      in .github/workflows/codeql.yml if it reads better as its own workflow; also on push to main.
   d. The security-reviewer sub-agent (from #24) is the 4th gate: document in docs/security.md that
      every PR gets its output as a comment, and link the PRs that have one.
3. Tell me which repo settings Haoran (admin) must turn on: secret scanning and push protection
   (Settings → Code security), and which check names to make required in the main ruleset.

Demonstrate: push (ask first) and show the passing run. Then show that a gate fails when it should:
on a throwaway branch, commit a fake AWS-style key string and show Gitleaks failing, then delete
that branch (ask before each push/delete). Screenshot both runs for the evidence folder.

Commits: ci(security): add Gitleaks, npm audit, and CodeQL gates (#19) and
docs(security): add OWASP Top 10 review (#19).
PR: Closes #19, AI disclosure. Ask before pushing.
```

---

### T12 — `/create-pr` skill (part of #23)

**Claude Code prompt:**

```text
Task T12 from docs/p3/handoff-sijia.md: my half of issue #23, the /create-pr skill.
Haoran's /fix-issue skill (.claude/skills/fix-issue/SKILL.md) is the style reference; read it first
(it may be on main or on branch origin/chore/23-fix-issue-skill: `git show origin/chore/23-fix-issue-skill:.claude/skills/fix-issue/SKILL.md`).

Branch: chore/23-create-pr-skill from up-to-date main.

Write .claude/skills/create-pr/SKILL.md (v1) with frontmatter (name: create-pr, description,
disable-model-invocation: true). Steps the skill follows:
1. Find the issue number from the branch name (feature/<n>-...); if none, ask.
2. Run the verify command; if it fails, stop and report.
3. Read the issue's AC with gh issue view <n>, the commits with git log origin/main..HEAD, and the diff stat.
4. Check that a test(...) commit comes before the first feat(...) commit for this issue; warn if not.
5. Draft: title = the main feat/fix commit subject; body = "Closes #<n>" (or "Part of #<n>" if any AC is
   unchecked), Summary, AC checklist with each AC mapped to its test (file › test name), How it was
   tested (commands + results), Screenshots placeholder for UI changes (desktop + 360px), "API changes"
   section if src/app/api changed, AI disclosure (tool used, what it wrote, what the human reviewed or changed).
6. Show the draft and wait for approval. Then push with -u and run gh pr create with reviewer CharlieRK.
7. Remind me to run the security-reviewer sub-agent and paste its output as a PR comment.

Commit: chore(claude): add /create-pr skill v1 (#23)
Then use it for real on my next PR. Afterwards, write down what went wrong or was missing, update the
skill to v2 with those fixes, and commit: chore(claude): update /create-pr skill to v2 (#23)
with a short "v1 → v2" changelog at the bottom of SKILL.md. Screenshot the skill running.
PR: "Part of #23" (Haoran's /fix-issue covers the rest). Ask before pushing.
```

---

### T13 — Profile setup and editing (#6) (cut first if late)

**Claude Code prompt:**

```text
Task T13 from docs/p3/handoff-sijia.md: issue #6 (US-03 profile). Run `gh issue view 6`.
Mockup: docs/mockups/09-profile.png. Sign-up (T4) already redirects to /profile.

Branch: feature/6-profile from up-to-date main.

Rules: src/lib/validation/users.ts updateProfileSchema: name 1–60 (trimmed), major ≤ 60 optional,
gradYear integer in a sensible range (current year to current year + 6) optional, interests: up to
5 tags, each 1–24 characters, trimmed, deduplicated case-insensitively.
Service src/lib/services/users.ts (extend it): getMyProfile, updateMyProfile, getPublicProfile
(name, major, gradYear, interests only — never email, role, status, or passwordHash).

Scope: GET/PATCH /api/v1/users/me, GET /api/v1/users/[id]; page src/app/(main)/profile/page.tsx with an
edit form (Field, Button, tag input with remove buttons and a "5 of 5" limit message), toast
"Profile saved", LogoutButton from T5, and ReportButton (T9) on other users' public profile view.

TDD: Red → test(profile): add failing tests for profile setup and editing (#6);
Green → feat(profile): add profile setup and editing (#6). Route tests include 401 when signed out and
prove the public profile has no email. E2E e2e/profile.spec.ts once the DB exists.

Verify, report, draft the PR (Closes #6, API changes, screenshots, AI disclosure). Ask before pushing.
```

---

### T14 — Review Haoran's PRs (#25), every day

P3 checks that reviews are balanced (±10%) and that reviews follow **C.L.E.A.R.** (use the format
from the course materials). For each of Haoran's PRs:

1. Run the `security-reviewer` sub-agent on his branch and paste the output as a PR comment.
2. Leave a review using C.L.E.A.R. with at least one concrete comment on the code (not just "LGTM").
3. Approve or request changes.

**Claude Code prompt (writer/reviewer: run it in a separate session from the one that wrote the code):**

```text
I'm reviewing PR #<number> on CharlieRK/buddyup as the second reviewer (writer/reviewer workflow, #25).
Don't edit any files.
1. gh pr view <number> and gh pr diff <number>; read the linked issue's AC with gh issue view.
2. Check: every AC has a test; red tests were committed before the implementation (git log on the PR
   branch); AGENTS.md rules (layering, auth first in routes, 401 test in every route test file, tokens
   instead of hex, accessibility, no any / ts-ignore, no new deps without discussion); security issues.
3. Run the security-reviewer sub-agent on the branch.
4. Draft my review in the C.L.E.A.R. format I'll paste below, with file:line references.
   Show it to me; I post it myself.
<paste the C.L.E.A.R. template from the course here>
```

---

### T15 — Blog post, sprint docs, standups, reflection (your part of #28)

Due Wed Dec 9, your last working day. **Write only true things:** don't backdate standups or
invent meetings. If Sprint 1 standups didn't happen, say so in the retro.

| Deliverable | Where | Notes |
|---|---|---|
| Standups (3+ per sprint, each of us) | `docs/p3/standups.md` | Date, Yesterday / Today / Blockers. Start today (Sprint 2 runs Nov 29 – Dec 9) and keep going to Dec 9. |
| Sprint 1 and 2 docs | `docs/p3/sprints/sprint-1.md`, `sprint-2.md` | Planning (goal, issues, owners, points) and retro (went well / didn't / what we changed), with links to PRs. |
| Blog post | `docs/p3/blog-post.md` (and wherever the course says to publish) | Suggested angle: "What changed when Claude Code had rules, hooks, skills and sub-agents" with 2–3 concrete examples from your PRs (e.g. the Zod code-point surprise in HW4, the security-reviewer catching something). |
| Individual reflection | `docs/p3/reflections/sijia.md` | Follow the course prompt. |

**Claude Code prompt:**

```text
Task T15 from docs/p3/handoff-sijia.md: help me draft my part of issue #28. Don't invent anything.
1. Gather facts: gh pr list --state all --author Sijia711, git log --author="Sijia" --oneline origin/main,
   the PR review comments I wrote, and docs/hw4/reflection.md for earlier lessons.
2. Draft docs/p3/sprints/sprint-1.md and sprint-2.md (planning + retro) from that history, leaving
   [TODO: Sijia] where only I know the answer (feelings, decisions made in Slack).
3. Draft docs/p3/blog-post.md (~1000–1500 words) with the angle in the handoff file, citing real PRs
   and commits by link. Mark any claim you couldn't verify.
4. Don't write standups or my reflection for me; give me a template for each.
Commit as docs(p3): add sprint docs and blog post draft (#28) only after I've edited them. Ask before pushing.
```

---

## 7. Evidence checklist (collect as you go)

Save screenshots in `docs/p3/evidence/` with clear names. P3 grades evidence, not just config.

- [ ] Red-test commit before every feat commit (T2, T4–T7, T9, T10, T13) — the git history is the evidence
- [ ] GitHub MCP and Playwright MCP each used in a session (T8)
- [ ] `security-reviewer` output as a comment on 2+ PRs (T8, T14)
- [ ] `test-writer` sub-agent used at least once (T8, any red phase)
- [ ] `/create-pr` running, plus the v1 → v2 commit (T12)
- [ ] `git worktree list` with two checkouts + two sessions side by side (T10)
- [ ] C.L.E.A.R. review comments on Haoran's PRs (T14)
- [ ] CI run with all stages green, and Gitleaks failing on a planted fake secret (T3, T11)
- [ ] 3+ standups in Sprint 2 (T15)

## 8. If you're blocked

- Waiting on Haoran (database, activities, detail page): keep going with mocks (`vi.mock("@/lib/db")`)
  and say so in the PR; don't build his parts yourself. Post in Slack with what you need and by when.
- A file in section 3.1 belongs to Haoran and you need a change: describe the change in Slack or as a
  PR comment; he makes it, or he OKs you making it.
- Something in this file conflicts with AGENTS.md: AGENTS.md wins; tell Haoran so we fix this file.
