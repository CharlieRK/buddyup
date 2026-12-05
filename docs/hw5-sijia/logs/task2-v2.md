# Task 2: `/review-pr` v2 on PR #47

Student: Sijia Chen · CS6983 AI Coding · HW5 · Project: BuddyUp

| | |
|---|---|
| Skill version | v2 (commit `d97221a`, [`.claude/skills/review-pr/SKILL.md`](../../../.claude/skills/review-pr/SKILL.md)) |
| PR reviewed | [#47](https://github.com/CharlieRK/buddyup/pull/47) "feat(activities): Explore feed with category and date filters (#8)", by Haoran (`CharlieRK`) |
| PR state when reviewed | Merged into `main` on 2026-12-04 21:28 UTC |
| Why this PR | A different teammate PR. It's a P0 story (US-05) that adds an API endpoint, so it exercises the new DoD/OpenAPI, CI and TDD checks. It's larger than task 1 (22 files, +1032/−2) |
| Run | 2026-12-04, 23:52:25 → 23:53:53 UTC, same worktree and branch as task 1 |
| Raw transcript | [`raw/task2-v2.jsonl`](raw/task2-v2.jsonl) (stream-json, unedited) |

## How it was invoked

Same as task 1. v2's extra read-only tools were added to the allow list, and the same write tools were blocked:

```bash
cd ~/buddyup-hw5-sijia
env -u ANTHROPIC_API_KEY claude -p "/review-pr 47" --output-format stream-json --verbose \
  --allowedTools "Read" "Grep" "Glob" "Bash(gh pr view:*)" "Bash(gh pr diff:*)" "Bash(gh pr checks:*)" \
                 "Bash(gh pr list:*)" "Bash(gh issue view:*)" "Bash(git log:*)" "Bash(git show:*)" \
                 "Bash(git diff:*)" "Bash(git merge-base:*)" "Bash(git fetch origin:*)" \
  --disallowedTools "Edit" "Write" "Bash(gh pr review:*)" "Bash(gh pr merge:*)" "Bash(gh pr comment:*)" \
                    "Bash(git push:*)" "Bash(git checkout:*)"
```

## Transcript (rendered from the raw JSON; long tool results are cut to 1,200 characters)

- session_id: `3332c8c7-8106-4733-a73e-ab60aa81d0e9`
- model: `claude-opus-5-5`
- cwd: `/Users/sijiachen/buddyup-hw5-sijia`
- permissionMode: `default`
- skill registered: `True`

**Tool call 1: `Bash`**

```
gh pr view 47 --json number,title,author,state,isDraft,mergedAt,baseRefName,headRefName,headRefOid,mergeable,mergeStateStatus,reviewDecision,body,files,commits,statusCheckRollup
```

<details><summary>Result (15939 chars)</summary>

```
{"author":{"id":"MDQ6VXNlcjU3NTE1OTAy","is_bot":false,"login":"CharlieRK","name":""},"baseRefName":"main","body":"Closes #8\n\n**Base `main`** (rebased 12/4 after #45 merged). Only this PR's three `#8` commits were replayed onto `main` with `git rebase --onto origin/main cd59a4e`, with no conflicts, plus one `style` commit (`c9e813a`) formatting the changed files at `printWidth: 120` for CI's Prettier step. **Next in the chain:** #49 (TopNav) → #57 (landing).\n\n## Summary\nExplore feed (US-05), API and page:\n\n- **`GET /api/v1/activities?category=&date=today|week|all`**: auth first (401), Zod query (400 with `fields.category` / `fields.date`), `200 { data }` with ISO dates. Same parser as the page (`lib/validation/activity-feed.ts`).\n- **`listUpcomingActivities`** (`lib/services/activities.ts`): `OPEN`/`FULL` only, `startTime > now`, soonest first, capped at 50 (no pagination yet; the PRD doesn't ask for it). Spots = capacity − host − approved requests, the same rule as #10's `MyActivityCard`. Only the viewer's own `PENDING`/`APPROVED` request is loaded, to show a flag.\n- **Campus time** (`lib/time/campus-time.ts`, `America/New_York` like #10): \"Today\" ends at campus midnight
… (14739 more characters truncated in this log)
```
</details>

**Tool call 2: `Bash`**

```
gh issue view 8
```

**Tool call 3: `Bash`**

```
gh pr diff 47
```

<details><summary>Result (1259 chars)</summary>

```
title:	Build Explore feed with category and date filters (US-05)
state:	CLOSED
author:	CharlieRK
labels:	estimate:3, feature, priority:P0, scope:mvp
comments:	0
assignees:	CharlieRK
projects:	
milestone:	Sprint 1
issue-type:	
parent:	
sub-issues:	
sub-issues-completed:	
blocked-by:	
blocking:	
number:	8
--
## User story
As a participant, I want to see upcoming activities and filter them so that I can find something to join.

## Acceptance criteria
- [ ] Feed shows upcoming, non-cancelled activities sorted by start time
- [ ] Each card shows title, category, time, location, host name, and spots left (seat dots)
- [ ] Can filter by category and by date (Today, This week, All upcoming)
- [ ] Empty state is shown when no activities match the filters
- [ ] Past activities do not appear in the feed

## Design
- Mockup: `docs/mockups/04-explore.png` (sidebar filters + card grid)
- API: `GET /api/v1/activities?category=&date=`

## Definition of Done
- [ ] Failing tests committed before the implementation (TDD)
- [ ] Unit/integration tests pass (`npm test`)
- [ ] E2E test covers the happy path (`npm run test:e2e`)
- [ ] Matches the mockup and passes the accessibility checks in AGENTS.md
- [
… (59 more characters truncated in this log)
```
</details>

<details><summary>Result (2171 chars)</summary>

```
<persisted-output>
Output too large (47.9KB). Full output saved to: /Users/sijiachen/.claude/projects/-Users-sijiachen-buddyup-hw5-sijia/3332c8c7-8106-4733-a73e-ab60aa81d0e9/tool-results/bauwfwfn4.txt

Preview (first 2KB):
diff --git a/docs/p3/evidence/t8-explore-desktop.png b/docs/p3/evidence/t8-explore-desktop.png
new file mode 100644
index 0000000..25ff823
Binary files /dev/null and b/docs/p3/evidence/t8-explore-desktop.png differ
diff --git a/docs/p3/evidence/t8-explore-mobile-empty.png b/docs/p3/evidence/t8-explore-mobile-empty.png
new file mode 100644
index 0000000..13de72b
Binary files /dev/null and b/docs/p3/evidence/t8-explore-mobile-empty.png differ
diff --git a/docs/p3/evidence/t8-explore-mobile.png b/docs/p3/evidence/t8-explore-mobile.png
new file mode 100644
index 0000000..a2b779d
Binary files /dev/null and b/docs/p3/evidence/t8-explore-mobile.png differ
diff --git a/e2e/explore.spec.ts b/e2e/explore.spec.ts
new file mode 100644
index 0000000..92228c2
--- /dev/null
+++ b/e2e/explore.spec.ts
@@ -0,0 +1,90 @@
+import { expect, test, type Page } from "@playwright/test";
+
+// US-05 Explore feed, desktop and mobile web (the `desktop` and `mobile` projects).
+//
+// STATUS:
… (971 more characters truncated in this log)
```
</details>

**Tool call 4: `Read`**

```
/Users/sijiachen/.claude/projects/-Users-sijiachen-buddyup-hw5-sijia/3332c8c7-8106-4733-a73e-ab60aa81d0e9/tool-results/bauwfwfn4.txt
```

<details><summary>Result (53859 chars)</summary>

```
1	diff --git a/docs/p3/evidence/t8-explore-desktop.png b/docs/p3/evidence/t8-explore-desktop.png
2	new file mode 100644
3	index 0000000..25ff823
4	Binary files /dev/null and b/docs/p3/evidence/t8-explore-desktop.png differ
5	diff --git a/docs/p3/evidence/t8-explore-mobile-empty.png b/docs/p3/evidence/t8-explore-mobile-empty.png
6	new file mode 100644
7	index 0000000..13de72b
8	Binary files /dev/null and b/docs/p3/evidence/t8-explore-mobile-empty.png differ
9	diff --git a/docs/p3/evidence/t8-explore-mobile.png b/docs/p3/evidence/t8-explore-mobile.png
10	new file mode 100644
11	index 0000000..a2b779d
12	Binary files /dev/null and b/docs/p3/evidence/t8-explore-mobile.png differ
13	diff --git a/e2e/explore.spec.ts b/e2e/explore.spec.ts
14	new file mode 100644
15	index 0000000..92228c2
16	--- /dev/null
17	+++ b/e2e/explore.spec.ts
18	@@ -0,0 +1,90 @@
19	+import { expect, test, type Page } from "@playwright/test";
20	+
21	+// US-05 Explore feed, desktop and mobile web (the `desktop` and `mobile` projects).
22	+//
23	+// STATUS: the signed-out redirect needs no database (the proxy checks the session cookie). The feed
24	+// scenarios need a signed-in user and real activities, so they only
… (52659 more characters truncated in this log)
```
</details>

**Tool call 5: `Bash`**

```
git fetch origin c9e813a742223a25629e14fe92d3b7e34a86f628 main
```

<details><summary>Result (163 chars)</summary>

```
From https://github.com/CharlieRK/buddyup
 * branch            c9e813a742223a25629e14fe92d3b7e34a86f628 -> FETCH_HEAD
 * branch            main       -> FETCH_HEAD
```
</details>

**Tool call 6: `Bash`**

```
gh pr view 50 --json mergedAt,title
```

<details><summary>Result (95 chars)</summary>

```
{"mergedAt":"2026-12-04T23:06:16Z","title":"feat(api): OpenAPI spec and Swagger UI docs (#18)"}
```
</details>

**Tool call 7: `Bash`**

```
git grep -n -i -E "get:|explore|listUpcoming|\"/activities\"|date" origin/main -- src/lib/openapi/spec.ts
```

<details><summary>Result (3095 chars)</summary>

```
origin/main:src/lib/openapi/spec.ts:4:import { FEED_DATE_VALUES } from "@/lib/validation/activity-feed";
origin/main:src/lib/openapi/spec.ts:5:import { resolveReportSchema, updateUserStatusSchema } from "@/lib/validation/admin";
origin/main:src/lib/openapi/spec.ts:7:import { createJoinRequestSchema, updateJoinRequestSchema } from "@/lib/validation/join-requests";
origin/main:src/lib/openapi/spec.ts:9:import { updateProfileSchema } from "@/lib/validation/users";
origin/main:src/lib/openapi/spec.ts:56:  const generated: JsonSchema = z.toJSONSchema(schema, { io: "input", target: "openapi-3.0" });
origin/main:src/lib/openapi/spec.ts:103:const isoDate = { type: "string", format: "date-time" };
origin/main:src/lib/openapi/spec.ts:143:      startTime: isoDate,
origin/main:src/lib/openapi/spec.ts:147:      createdAt: isoDate,
origin/main:src/lib/openapi/spec.ts:148:      updatedAt: isoDate,
origin/main:src/lib/openapi/spec.ts:158:    startTime: isoDate,
origin/main:src/lib/openapi/spec.ts:176:    startTime: isoDate,
origin/main:src/lib/openapi/spec.ts:208:    createdAt: isoDate,
origin/main:src/lib/openapi/spec.ts:240:        createdAt: isoDate,
origin/main:src/lib/openapi/spec.ts:257:    
… (1895 more characters truncated in this log)
```
</details>

**Tool call 8: `Bash`**

```
git grep -n -E "enum ActivityStatus" -A 8 c9e813a742223a25629e14fe92d3b7e34a86f628 -- prisma/schema.prisma
```

<details><summary>Result (error) (51 chars)</summary>

```
Exit code 128
fatal: unable to resolve revision: -A
```
</details>

**Tool call 9: `Bash`**

```
git grep -n -E "E2E_DATABASE|playwright|DATABASE_URL" c9e813a742223a25629e14fe92d3b7e34a86f628 -- .github/workflows
```

<details><summary>Result (1569 chars)</summary>

```
c9e813a742223a25629e14fe92d3b7e34a86f628:.github/workflows/ci.yml:43:  DATABASE_URL: postgresql://ci:ci@localhost:5432/buddyup_ci
c9e813a742223a25629e14fe92d3b7e34a86f628:.github/workflows/ci.yml:132:    # this job and holds nothing. Its name contains "test" and differs from DATABASE_URL, which is what
c9e813a742223a25629e14fe92d3b7e34a86f628:.github/workflows/ci.yml:161:      # TEST_DATABASE_URL is empty on purpose: integration files skip here, so Vitest's parallel file
c9e813a742223a25629e14fe92d3b7e34a86f628:.github/workflows/ci.yml:165:          TEST_DATABASE_URL: ""
c9e813a742223a25629e14fe92d3b7e34a86f628:.github/workflows/ci.yml:193:      # above (no Neon host, no query overrides, name contains "test", not DATABASE_URL).
c9e813a742223a25629e14fe92d3b7e34a86f628:.github/workflows/ci.yml:194:      # One step, one TEST_DATABASE_URL: the guard checks the exact value the tests get. check-url
c9e813a742223a25629e14fe92d3b7e34a86f628:.github/workflows/ci.yml:196:      # contains "test", not DATABASE_URL). Then one file at a time (--no-file-parallelism, one worker),
c9e813a742223a25629e14fe92d3b7e34a86f628:.github/workflows/ci.yml:202:          TEST_DATABASE_URL: postgresql://ci_tes
… (369 more characters truncated in this log)
```
</details>

**Assistant:**

Still on PR #47. Checking the CI E2E job and the activity status enum, then I'll write the review.

**Tool call 10: `Bash`**

```
git show "c9e813a742223a25629e14fe92d3b7e34a86f628:.github/workflows/ci.yml"
```

<details><summary>Result (14586 chars)</summary>

```
# BuddyUp CI: the 8 stages required by P3 (issue #2).
#
#   1 install    npm ci (checks the lockfile, warms the npm cache)
#   2 lint       eslint + prettier. Prettier runs on the files the PR or push changes (merge base to
#                HEAD), not yet on the whole repository: see docs/formatting.md for why and for the
#                switch to `npm run format:check`. Its own tests (`npm run test:scripts`) run here too.
#                The Claude Code hook tests (.claude/hooks/*.test.mjs, #22) run here once the hooks exist.
#   3 typecheck  next typegen + prisma generate + tsc
#   4 test       vitest with coverage, fails below 70% lines, uploads the report. Then the
#                real-database tests (*.integration.test.ts) against a disposable postgres:17 service,
#                one file at a time, once prisma/migrations exist; until then PENDING, not passed.
#   5 build      next build (dummy env, no real secrets)
#   6 e2e        Playwright desktop + mobile against a Postgres service container.
#                Runs only when prisma/migrations and e2e/*.spec.ts both exist; otherwise the job
#                is green but reports PENDING / OUTSTANDING in its summary. A pe
… (13386 more characters truncated in this log)
```
</details>

**Tool call 11: `Bash`**

```
git grep -n "enum ActivityStatus" c9e813a742223a25629e14fe92d3b7e34a86f628 -- prisma/schema.prisma
```

<details><summary>Result (86 chars)</summary>

```
c9e813a742223a25629e14fe92d3b7e34a86f628:prisma/schema.prisma:37:enum ActivityStatus {
```
</details>

**Tool call 12: `Bash`**

```
git show "c9e813a742223a25629e14fe92d3b7e34a86f628:prisma/schema.prisma"
```

<details><summary>Result (3550 chars)</summary>

```
// This is your Prisma schema file,
// learn more about it in the docs: https://pris.ly/d/prisma-schema

// Get a free hosted Postgres database in seconds: `npx create-db`

generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

// ---------- BuddyUp data model (see docs/PRD.md section 8) ----------

enum Role {
  USER
  ADMIN
}

enum UserStatus {
  ACTIVE
  SUSPENDED
}

enum Category {
  SPORTS
  STUDY
  FOOD
  ARTS_CULTURE
  OUTDOORS
  GAMING
  OTHER
}

enum ActivityStatus {
  OPEN
  FULL
  CANCELLED
  COMPLETED
}

enum RequestStatus {
  PENDING
  APPROVED
  DECLINED
  WITHDRAWN
}

enum ReportTarget {
  ACTIVITY
  USER
}

enum ReportReason {
  SPAM
  HARASSMENT
  UNSAFE
  OTHER
}

enum ReportStatus {
  OPEN
  DISMISSED
  ACTIONED
}

model User {
  id               String        @id @default(cuid())
  email            String        @unique
  passwordHash     String
  name             String
  major            String?
  gradYear         Int?
  interests        String[]
  role             Role          @default(USER)
  status           UserStatus    @default(ACTIVE)
  createdAt        DateTime      @defau
… (2350 more characters truncated in this log)
```
</details>

**Assistant:**

## Review: #47 feat(activities): Explore feed with category and date filters (#8) (retrospective)
This is a retrospective review: the PR was merged at 2026-12-04 21:28 UTC, so every finding below is a follow-up, not a merge condition.
**Verdict: Would have approved, with comments.** Blocking: 0, should-fix: 2, nits: 2.

**Facts**
| State | Base (stack) | Mergeable | CI | TDD order |
|---|---|---|---|---|
| MERGED (review: APPROVED) | `main`, not stacked | n/a (merged) | 12 success, 0 failed, 0 pending (install, lint, typecheck, test, build, e2e, gitleaks, npm-audit, CodeQL ×2, Vercel ×2) | test `c534f6e` → feat `1f26e82` ✓, then docs `f4339c7`, style `c9e813a` |

**C (Context):** Adds the Explore feed for US-05 and closes #8 (P0). It adds `GET /api/v1/activities?category=&date=`, `listUpcomingActivities`, campus-time helpers (America/New_York), the `/explore` page (static shell plus `<Suspense>`), and the `ActivityCard`, `SpotsBadge` and `ExploreFilters` components. The PR body gives the TDD commits as `e65314f → 14d1fd7`, but those are pre-rebase SHAs. On the merged branch they are `c534f6e → 1f26e82`. The order is still correct.

**L (Logic):**
- The service filters on `status in [OPEN, FULL]`, `startTime > now` and the optional category, sorts by `startTime asc` and returns at most 50 (`FEED_LIMIT`).
- Spots left = capacity − host − approved requests, floored at 0.
- The viewer flag comes only from the viewer's own PENDING or APPROVED request.
- `campusMidnight` does two passes to handle DST, and I traced it as correct. The tests cover late evening and the March DST switch.
- With a bad query, the page falls back to "all" while the API returns 400. That difference is deliberate and tested.

**E (Evidence):**
| AC | Implemented | Tests (at head) |
|---|---|---|
| AC1 Upcoming, non-cancelled, sorted by start | ✓ | `activities.feed.test.ts` "asks only for open or full…", "sorts by start time…"; `ExploreContent.test.tsx` order test; E2E "shows a new upcoming activity…" (skipped in CI, see finding 1) |
| AC2 Card shows title, category, time, location, host, spots | ✓ | `ActivityCard.test.tsx` "shows category, time, location, host and spots left"; `SpotsBadge.test.tsx`; feed service mapping tests |
| AC3 Filter by category and date | ✓ | `activity-feed.test.ts`, `campus-time.test.ts`, service filter tests, `ExploreFilters.test.tsx`, `route.get.test.ts` "passes the viewer and the filters…"; E2E "filters by category and date" (skipped in CI) |
| AC4 Empty state | ✓ | `ExploreContent.test.tsx` "shows an empty state that invites creating an activity" |
| AC5 No past activities | ✓ | `activities.feed.test.ts` "asks only for open or full activities that start after now" |

The AC1 and AC5 unit tests mock `@/lib/db` and only check the Prisma `where` clause. Only the E2E spec runs those rules against real data.

**A (Architecture):**
- The handler runs `requireUser()`, then the Zod query parse, then the service, then `ok`/`errorResponse`. That is the required order; there is no body or rate limit on this GET.
- Business rules live in the service. The page is a Server Component that reads the service directly, which §2.2 allows.
- One Zod parser (`lib/validation/activity-feed.ts`) is shared by the page and the API.
- No new dependencies. No `any`, `!` or `eslint-disable`.
- The category colour is set with an inline `style`, but the value comes from `lib/constants/categories.ts`, which §5.3 sanctions.
- **OpenAPI:** the PR doesn't touch `src/lib/openapi/spec.ts`. That file didn't exist yet: #50 merged at 23:06, after this PR. The PR body's ticked "OpenAPI (#18)" item is therefore a description, not a change in this diff. On `main` the spec now documents the endpoint (`src/lib/openapi/spec.ts:382` on `origin/main`), so nothing is left open.

**R (Risks):**
- The P0 happy-path E2E never runs in CI (finding 1), so a regression in the real query or the rendering could merge on green.
- The 50-row cap without pagination will hide later activities once the feed grows. The author has noted this.

**Findings**
1. **[Should-fix, follow-up] The Explore E2E scenarios are always skipped in CI.** See `e2e/explore.spec.ts:44` (at `c9e813a`).
   - **Why:** `test.skip(process.env.E2E_DATABASE !== "1", …)`. The CI `e2e` job (`.github/workflows/ci.yml` at head) starts Postgres and runs `prisma migrate deploy` but never sets `E2E_DATABASE=1`. Only the signed-out redirect runs, which matches the PR body's "56 passed, 58 skipped". The DoD requires E2E on the happy path for P0 stories. The PR body says it ran 8/8 locally, which I can't verify. This gating pattern already existed in the other DB specs; this PR follows it rather than introducing it.
   - **Fix:** set `E2E_DATABASE: "1"` on the e2e job, plus a seeded user or a test-only sign-up limit to avoid the 5-per-IP sign-up rate limit the PR body mentions (#20).
2. **[Should-fix, follow-up] A joined viewer's seat isn't highlighted.** See `src/components/activities/ActivityCard.tsx:46` (at `c9e813a`).
   - **Why:** `mine={activity.viewer === "HOSTING"}`. AGENTS.md §5.3 says the `sun` dot marks the current user, which includes a JOINED viewer. The author lists this as a known follow-up.
   - **Fix:** pass `mine` for `HOSTING` or `JOINED`, and add a test for the joined case.
3. **[Nit] The API and the page handle a repeated query parameter differently.** See `src/app/api/v1/activities/route.ts:41` (at `c9e813a`).
   - **Why:** `Object.fromEntries(searchParams)` keeps the *last* value of a repeated parameter. `parseFeedQuery` documents and tests "first value" (`src/lib/validation/activity-feed.ts:18`), but that only holds on the page path. So `?category=FOOD&category=STUDY` gives STUDY from the API and FOOD on the page.
   - **Fix:** build the input with `searchParams.get("category")` / `get("date")`, or pass `getAll()` arrays.
4. **[Nit] "Requested" uses the green Joined/Hosting style.** See `src/components/activities/ActivityCard.tsx:32` (at `c9e813a`).
   - **Why:** every flag uses `bg-ok-soft text-ok`, but §5.2 reserves `ok-soft` for Joined/Hosting flags. A pending request in green reads as accepted.
   - **Fix:** give REQUESTED a neutral style such as `bg-surface-2 text-muted`.

**Not checked**
- How the UI compares with mockup `04-explore.png`, and the PR body's 44×44 px and overflow claims: I didn't open the screenshots or run the app.
- Whether the real Prisma query works (the filtered `_count`, the `take: 1` relation select): every unit test mocks `db`, and the E2E that would exercise it is skipped in CI.
- Whether the activities of suspended hosts should be hidden from the feed: neither the issue nor the diff addresses it.

Nothing was posted to GitHub. This is a draft for you to read and decide whether to post.

---

- result: `success`, is_error: `False`
- turns: 13, duration: 86s, cost: $0.88
- permission_denials: `[]`


## Checking the review's facts and findings myself (after the run)

PR head `c9e813a`, checked with `git show` and `gh pr view 47 --json statusCheckRollup,commits`:

| v2 claim | Check | Holds? |
|---|---|---|
| CI: 12 success | 11 CheckRuns `SUCCESS` + 1 StatusContext (`Vercel`, `SUCCESS`) | Yes |
| TDD: test `c534f6e` → feat `1f26e82` | Commit list: `c534f6e test(...)`, `1f26e82 feat(...)`, `f4339c7 docs`, `c9e813a style` | Yes |
| 1. Explore E2E always skipped in CI, `e2e/explore.spec.ts:44` | Line 44: `test.skip(process.env.E2E_DATABASE !== "1", NEEDS_DATABASE);`. `E2E_DATABASE` appears 0 times in `ci.yml` at head | Yes |
| 2. Joined seat not highlighted, `ActivityCard.tsx:46` | `mine={activity.viewer === "HOSTING"}` | Yes |
| 3. Repeated query param: last value in API, first on page, `route.ts:41` / `activity-feed.ts:18` | `Object.fromEntries(new URL(request.url).searchParams)`; comment "a repeated parameter uses its first value" | Yes |
| 4. "Requested" in green, `ActivityCard.tsx:32` | `bg-ok-soft ... text-ok` for every flag | Yes |

All 4 findings and both facts I checked were correct, and every finding came with a `path:line` that pointed to the problem.

## v1 vs v2: did v2 fix the v1 problems?

| v1 problem | Task 1 (v1, PR #48) | Task 2 (v2, PR #47) | Fixed? |
|---|---|---|---|
| P1 Mode for merged PRs | "Verdict: Approve"; the merge was a side note | Header "(retrospective)", "Would have approved, with comments", findings marked "follow-up" | Yes |
| P2 CI | "CI status … weren't verified" | Facts table: 12 success, 0 failed, 0 pending, all listed by name | Yes |
| P3 Base / stack / mergeable | Not checked | "`main`, not stacked", "n/a (merged)" | Partly. The step ran, but both PRs were already rebased onto `main`, so the stacked-PR branch of the step never ran (see limitations) |
| P4 TDD order | Not checked | `c534f6e` → `1f26e82` ✓. It also spotted that the SHAs in the PR body are from before the rebase | Yes |
| P5 Which ref was read | `Grep` on `main` with no ref named | Fetched the head SHA, read every PR file at `c9e813a`, and labeled the one `main` read as "`spec.ts:382` on `origin/main`" | Yes |
| P6 Line numbers / severity / verdict | No lines; "Medium/Low/Nit" undefined | 4/4 findings with `path:line (at c9e813a)`, Should-fix/Nit, counts in the header | Yes, with one judgment call (below) |
| P7 Refused compound command | 1 permission denial | 0 permission denials | Yes |

| Metric | v1 (task 1) | v2 (task 2) |
|---|---|---|
| Turns / duration / cost | 8 / 61 s / $0.61 | 13 / 86 s / $0.88 |
| Permission denials | 1 | 0 |
| Failed tool calls | 1 (the denial) | 1 (`git grep … -A 8` with the flag after the revision) |
| Findings with `path:line` | 0 of 6 | 4 of 4 |
| CI / TDD / state facts in the review | none | all three |
| Findings I checked that were wrong | 0 of 3 | 0 of 4 |

## Limitations still visible in the v2 run

1. **The stacked-PR and conflict checks were never really tested.** The repo had no open PR when I ran the skill
   (all 25 PRs were merged), and both PRs I reviewed had been rebased onto `main` before merging. The skill only
   sees the current `baseRefName`, so the history ("was stacked on #45") shows up only because the PR body says so.
   Testing the `mergeable`/`CONFLICTING` and parent-PR paths would need an open PR.
2. **The severity call is still a judgment.** The table says "P0 without E2E → Blocking". The run rated "E2E always
   skipped in CI" as Should-fix, because an E2E spec does exist and the skip pattern was already in the repo. That
   reasoning is defensible and written out in the review, but a stricter reading of the table would call it Blocking.
   v3 could define what counts as "has E2E" (for example, "runs in CI").
3. **It went a little beyond the shell rules.** It used `git grep` (not in the skill's list, though it's read-only,
   so it wasn't refused). `git fetch origin <sha> main` fetched `main` as well as the head SHA. Both are harmless,
   but the allow list isn't the whole story: the command line's `--disallowedTools` is the real guard.
4. **It costs more.** v2 is about 45% slower and more expensive (13 vs 8 turns), mostly because of the extra fact
   checks and reading `ci.yml` and `schema.prisma` in full.
5. **Some things are still not checked:** the mockup and screenshots, whether the code runs against a real database, and
   accessibility in a browser. The review lists these under "Not checked". The Playwright MCP could cover them in a
   later version.

## Repeat run (interactive, screenshot `02-skill-v2-execution.png`)

I ran `/review-pr 47` again in an interactive session (2026-12-05 00:05 UTC, 1m 26s) for the screenshot. The v2
behavior held: retrospective mode, facts, findings with severity and `path:line`, "Pre-existing" and "Not checked",
and nothing posted. The findings were **not identical** to the headless run. It added two correct Should-fix
items: the OpenAPI spec isn't in this PR, and the count is wrong above 50 activities (`ExploreContent.tsx:25`,
`activities.ts:66`). It also put one line number 3 lines off (`ActivityCard.tsx:49`; the real line is 46). Details in
[`interactive-runs.md`](interactive-runs.md). Lesson: the skill fixes the *structure* of the review, but which
findings come up still varies from run to run.
