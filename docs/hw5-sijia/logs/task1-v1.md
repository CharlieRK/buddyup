# Task 1: `/review-pr` v1 on PR #48

Student: Sijia Chen · CS6983 AI Coding · HW5 · Project: BuddyUp

| | |
|---|---|
| Skill version | v1 (commit `5e46cb3`, frozen copy in [`../skill-v1.md`](../skill-v1.md)) |
| PR reviewed | [#48](https://github.com/CharlieRK/buddyup/pull/48) "feat(activities): activity detail page (#9)", by Haoran (`CharlieRK`) |
| PR state when reviewed | Merged into `main` on 2026-12-04 22:45 UTC. It used to be a stacked PR, then was rebased onto `main` |
| Why this PR | It's a teammate's PR, a medium size (13 files, +796/−7), and a P0 user story (US-06) with clear acceptance criteria. I hadn't seen this version of it before. |
| Run | 2026-12-04, 23:49:17 → 23:50:19 UTC, in the worktree `buddyup-hw5-sijia` (branch `chore/hw5-sijia-review-pr-skill`) |
| Raw transcript | [`raw/task1-v1.jsonl`](raw/task1-v1.jsonl) (stream-json, unedited) |

## How it was invoked

The skill was called as a real slash command in a headless Claude Code session started from the worktree,
so Claude Code loaded it from `.claude/skills/review-pr/SKILL.md`. The init event lists
`review-pr` under `slash_commands`. Write tools and every GitHub write command were blocked on the command line,
in addition to the skill's own `allowed-tools`:

```bash
cd ~/buddyup-hw5-sijia
env -u ANTHROPIC_API_KEY claude -p "/review-pr 48" --output-format stream-json --verbose \
  --allowedTools "Read" "Grep" "Glob" "Bash(gh pr view:*)" "Bash(gh pr diff:*)" "Bash(gh issue view:*)" \
                 "Bash(git log:*)" "Bash(git show:*)" "Bash(git diff:*)" \
  --disallowedTools "Edit" "Write" "Bash(gh pr review:*)" "Bash(gh pr merge:*)" "Bash(gh pr comment:*)" \
                    "Bash(git push:*)" "Bash(git checkout:*)"
```

**Failed first attempt (kept for honesty):** the first run, at 23:49:04 UTC, had the same command but no
`env -u ANTHROPIC_API_KEY`. It stopped at once with `Credit balance is too low` (`billing_error`), because the shell's
API key has no credit. The skill had already loaded at that point (`review-pr` is in the init event). The
transcript is [`raw/task1-v1-attempt0-billing.jsonl`](raw/task1-v1-attempt0-billing.jsonl). The second run unset
that variable for the child process only, so it used my Claude login instead. The key was never printed.

## Transcript (rendered from the raw JSON; long tool results are cut to 1,200 characters)

- session_id: `a6df6c2b-4d86-4592-98d8-73e5a17d3d5d`
- model: `claude-opus-5-5`
- cwd: `/Users/sijiachen/buddyup-hw5-sijia`
- permissionMode: `default`
- skill registered: `True`

**Tool call 1: `Bash`**

```
gh pr view 48 --json number,title,author,state,baseRefName,headRefName,body,files,headRefOid
```

<details><summary>Result (7880 chars)</summary>

```
{"author":{"id":"MDQ6VXNlcjU3NTE1OTAy","is_bot":false,"login":"CharlieRK","name":""},"baseRefName":"main","body":"Closes #9\n\nBased on `main` (after #49). Only this PR's 3 commits for #9 are on the branch. Everything it uses is already on `main`: #10's `JoinRequestButton` and `getViewerJoinState`, #16's `ReportButton`, #6's `/users/[id]`, #7's activity service, categories and `SeatDots`, and #8's campus time.\n\n## Rebased onto `main` (12/4)\nThe two #9 commits were moved off the old base (#41 plus the merge commits `d6e54c9` / `05754aa`) and put on `main@df6abeb` with `git cherry-pick`, with **no conflicts**. A `style` commit (`597eef4`) formats the changed files with Prettier at 120 columns for CI's format check; it only changes line wrapping.\n\nChecked locally on `597eef4`:\n```\nnpm test                                             # 1574/1574, real-database tests included\nnpx tsc --noEmit && npm run lint                     # clean\nnpm run format:check:changed -- --base origin/main   # clean\nnext build                                           # passes\nplaywright (desktop + mobile)                        # 58 passed, 66 skipped (database scenarios)\n```\n\n## Summary\nAct
… (6680 more characters truncated in this log)
```
</details>

**Tool call 2: `Bash`**

```
gh issue view 9; gh pr diff 48
```

<details><summary>Result (2215 chars)</summary>

```
<persisted-output>
Output too large (38.6KB). Full output saved to: /Users/sijiachen/.claude/projects/-Users-sijiachen-buddyup-hw5-sijia/a6df6c2b-4d86-4592-98d8-73e5a17d3d5d/tool-results/bqz5r4roj.txt

Preview (first 2KB):
title:	Build activity detail page (US-06)
state:	CLOSED
author:	CharlieRK
labels:	estimate:2, feature, priority:P0, scope:mvp
comments:	0
assignees:	
projects:	
milestone:	Sprint 1
issue-type:	
parent:	
sub-issues:	
sub-issues-completed:	
blocked-by:	
blocking:	
number:	9
--
## User story
As a participant, I want to see full details before I join.

## Acceptance criteria
- [ ] Detail page shows all activity fields, the host's profile summary, and the approved member list
- [ ] Shows the correct action for the viewer: "Request to join", "Requested", "Joined", "Full", or "Manage requests" (host)

## Design
- Mockup: `docs/mockups/05-activity-detail.png` (two columns, sticky "Who's going" panel)
- API: `GET /api/v1/activities/:id`

## Definition of Done
- [ ] Failing tests committed before the implementation (TDD)
- [ ] Unit/integration tests pass (`npm test`)
- [ ] E2E test covers the happy path (`npm run test:e2e`)
- [ ] Matches the mockup and passes the accessibi
… (1015 more characters truncated in this log)
```
</details>

**Tool call 3: `Read`**

```
/Users/sijiachen/.claude/projects/-Users-sijiachen-buddyup-hw5-sijia/a6df6c2b-4d86-4592-98d8-73e5a17d3d5d/tool-results/bqz5r4roj.txt
```

<details><summary>Result (42298 chars)</summary>

```
30	- [ ] Unit/integration tests pass (`npm test`)
31	- [ ] E2E test covers the happy path (`npm run test:e2e`)
32	- [ ] Matches the mockup and passes the accessibility checks in AGENTS.md
33	- [ ] PR links this issue (`Closes #<number>`) and CI is green
34	
35	diff --git a/e2e/activity-detail.spec.ts b/e2e/activity-detail.spec.ts
36	new file mode 100644
37	index 0000000..994e3bc
38	--- /dev/null
39	+++ b/e2e/activity-detail.spec.ts
40	@@ -0,0 +1,75 @@
41	+import { expect, test, type Page } from "@playwright/test";
42	+
43	+// US-06 activity detail, desktop and mobile web (the `desktop` and `mobile` projects).
44	+//
45	+// STATUS: the signed-out redirect needs no database. The host scenario needs the database
46	+// (E2E_DATABASE=1). The participant scenario also needs #10's join request store, which still
47	+// fails closed until it is bound to lib/db.ts (its TODO(#1)), so it is test.fixme until then.
48	+
49	+const NEEDS_DATABASE = "Needs the database (issue #1). Set E2E_DATABASE=1 once migrations exist.";
50	+
51	+async function signUp(page: Page, name: string) {
52	+  const email = `e2e-detail-${Date.now()}-${Math.floor(Math.random() * 1e6)}@northeastern.edu`;
53	+  await page
… (41098 more characters truncated in this log)
```
</details>

**Tool call 4: `Bash`**

```
cd /Users/sijiachen/buddyup-hw5-sijia; H=597eef40c614c571ffa09146768b476b86298258; git cat-file -t $H 2>&1; git show $H:src/lib/text/initials.ts 2>&1 | head -20; git log --oneline -3 -- src/lib/text/initials.ts; grep -n -A15 "model JoinRequest" prisma/schema.prisma; grep -rn "activities/{id}\b\|/activities/{id}:" docs/ public/ src/ 2>/dev/null | grep -v requests | head; git log --oneline main -8
```

<details><summary>Result (error) (58 chars)</summary>

```
A variable in this command can't be checked before it runs
```
</details>

**Tool call 5: `Bash`**

```
cd /Users/sijiachen/buddyup-hw5-sijia; git cat-file -t 597eef40c614c571ffa09146768b476b86298258 2>&1; git show 597eef40c614c571ffa09146768b476b86298258:src/lib/text/initials.ts 2>&1 | head -20; git log --oneline -3 -- src/lib/text/initials.ts; grep -n -A15 "model JoinRequest" prisma/schema.prisma
```

<details><summary>Result (1116 chars)</summary>

```
commit
// "Kevin Park" -> "KP", "Leo" -> "L". Same rule as the profile card (#6).
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((part) => part?.charAt(0).toUpperCase() ?? "").join("");
}
df6abeb feat(layout): add TopNav to the signed-in pages (#46) (#49)
106:model JoinRequest {
107-  id         String        @id @default(cuid())
108-  activity   Activity      @relation(fields: [activityId], references: [id], onDelete: Cascade)
109-  activityId String
110-  user       User          @relation(fields: [userId], references: [id])
111-  userId     String
112-  message    String?
113-  status     RequestStatus @default(PENDING)
114-  createdAt  DateTime      @default(now())
115-
116-  @@unique([activityId, userId])
117-  // Request to join counts the user's PENDING requests in a Serializable transaction (#10); without
118-  // this index Postgres takes coarse predicate locks and raises spurious P2034s.
119-  @@index([userId, status])
120-}
121-
```
</details>

**Assistant:**

Checking two more things: whether the OpenAPI spec on `main` lists this endpoint, and how `getViewerJoinState` handles a missing activity.

**Tool call 6: `Grep`**

```
/activities/\{id\}["':]
```

<details><summary>Result (131 chars)</summary>

```
src/lib/openapi/spec.test.ts:29:        "GET /api/v1/activities/{id}",
src/lib/openapi/spec.ts:427:    "/api/v1/activities/{id}": {
```
</details>

**Tool call 7: `Grep`**

```
export async function getViewerJoinState
```

<details><summary>Result (1790 chars)</summary>

```
src/lib/services/join-requests.ts:343:export async function getViewerJoinState(
src/lib/services/join-requests.ts-344-  user: Actor,
src/lib/services/join-requests.ts-345-  activityId: string,
src/lib/services/join-requests.ts-346-  store: JoinRequestStore = getJoinRequestStore(),
src/lib/services/join-requests.ts-347-): Promise<{ viewerState: ViewerJoinState; requestId?: string }> {
src/lib/services/join-requests.ts-348-  return store.transaction(async (tx) => {
src/lib/services/join-requests.ts-349-    const activity = await tx.getActivityForJoin(activityId);
src/lib/services/join-requests.ts-350-    if (!activity) throw new HttpError(404, "NOT_FOUND", "That activity doesn't exist.");
src/lib/services/join-requests.ts-351-    if (activity.hostId === user.id) return { viewerState: "host" as const };
src/lib/services/join-requests.ts-352-
src/lib/services/join-requests.ts-353-    const existing = await tx.findRequest(activity.id, user.id);
src/lib/services/join-requests.ts-354-    if (existing?.status === "PENDING") return { viewerState: "pending" as const, requestId: existing.id };
src/lib/services/join-requests.ts-355-    if (existing?.status === "APPROVED") return { viewerState:
… (590 more characters truncated in this log)
```
</details>

**Assistant:**

## Review: #48 feat(activities): activity detail page (#9)
Verdict: **Approve** (with follow-ups). Note: the PR is already **merged**, so treat this as a retrospective review.

**C — Context:** Closes #9 (US-06, activity detail). It adds `getActivityDetail` to the activities service, `GET /api/v1/activities/:id`, and the `/activities/[id]` page: a static "Back to Explore" shell with a `<Suspense>`-wrapped `ActivityDetailContent`. It also adds `HostCard` and a large (`lg`) variant of `SeatDots`. For the join button it reuses #10's `JoinRequestButton` and `getViewerJoinState`, and for reporting it reuses #16's `ReportButton`. There are 13 files: 4 implementation files, 1 E2E spec, and test files for the rest.

**L — Logic:**
- **Service** (`src/lib/services/activities.ts`):
  - The host is fetched with a `select` that lists only `id, name, major, gradYear`, so email, role and status can't leak.
  - Members are listed host first, then the `APPROVED` requests.
  - `spotsLeft` is clamped with `Math.max(0, …)`.
  - `pendingCount` is only returned when the viewer is the host.
  - A malformed id gets a 404 before any query is made, thanks to `ACTIVITY_ID_PATTERN`.
- **Route** (`src/app/api/v1/activities/[id]/route.ts`): checks `requireUser()` first, then calls the service. The host is identified from the detail itself; everyone else's state comes from `getViewerJoinState`. All errors go through `errorResponse`.
- **Page:** the 404 from the service becomes `notFound()`. A cancelled activity shows a notice. The host sees "Manage requests (N)"; everyone else sees the join button plus the report button.

**E — Evidence:**

| AC | Tests |
|---|---|
| AC1: every field, the host summary, the approved members | `activities.detail.test.ts` (fields, host `select` without private fields, member order, counts, 404s), `ActivityDetailContent.test.tsx` (3 AC1 cases), `HostCard.test.tsx`, `SeatDots.large.test.tsx`, `route.test.ts` |
| AC2: the right action for each viewer | `ActivityDetailContent.test.tsx` (`it.each` over all 6 non-host states, plus the host's "Manage requests (2)"), `route.test.ts` (host gets `{state:"host"}`, join service not called) |
| 401 | `route.test.ts › returns 401 when not signed in`. On the page, `requirePageUser("/activities/act-1")` is checked. |

The page tests mock `JoinRequestButton`, so the actual labels for each state ("Request to join", "Requested", "Joined", "Full") are only tested in #10's own tests. That's a fair split, but this PR's tests don't prove the labels.

**A — Architecture:** The layering is correct: page → service for reads, and route → service. The route handler is thin. There are no mutations, so neither Server Actions nor a body/Zod step is needed. I found no `any`, `@ts-ignore`, `eslint-disable` or `!`. Colors use design tokens throughout. The one inline `style={{ backgroundColor: color }}` takes its value from `CATEGORIES`, which AGENTS.md §5.3 allows. Initials come from `lib/text/initials.ts`, which is already on `main`. There are no new dependencies. The OpenAPI entry (`src/lib/openapi/spec.ts:427`) and its test are on `main` now through #18.

**R — Risks:**
- **E2E and the mockup were never checked.** In the PR's own Definition of Done, the E2E item and the "mockup and accessibility in a real browser" item are both unchecked:
  - The host scenario is skipped unless `E2E_DATABASE=1` is set, and the PR says it has never run.
  - The participant scenario is a `test.fixme`.
  - US-06 is P0, so AGENTS.md §8 isn't fully met. The follow-up PR the PR description promises should be tracked as an issue.
- **The detail and the viewer state can disagree.** They come from two separate reads (`getActivityDetail`, then `getViewerJoinState` in its own transaction). If a request is approved between the two, the panel could show "1 spot left" next to a "Full" state. It's read-only and short-lived, so the risk is low.

### Findings
1. **Medium: P0 E2E and mockup/a11y check are missing** (`e2e/activity-detail.spec.ts`). The host test is gated and has never run, and the participant test is `fixme`. There is no browser check at 1280×800 or 390×844. A follow-up issue should be opened or linked.
2. **Low: the viewer's own seat isn't shown in `sun`** (`ActivityDetailContent.tsx`, `SeatDots.tsx`). AGENTS.md §5.3 says the current user's seat is `sun`. The page never passes `mine`. Also, in the `lg` variant `mine` colors seat 0, which here is the **host**, so the prop can't be reused for an approved member as it stands. A follow-up needs a "mine index" or a per-seat flag.
3. **Low: the member order is described wrongly.** The code and the test say "approval order", but `orderBy: { createdAt: "asc" }` sorts by **request** time, and `JoinRequest` has no approval timestamp in the schema. Either fix the comment and test name, or add a `decidedAt` in a later migration.
4. **Nit: the host check is indirect** (`ActivityDetailContent.tsx`). "Host" is inferred from `viewerState === null`. It works today because `join` is only `null` when `isHost`. Passing `isHost` explicitly would make it robust and clearer. It's display-only either way; the requests page must enforce host-only access on the server.
5. **Nit: the path param isn't parsed with Zod.** The id is checked with a regex in the service rather than a shared Zod schema. AGENTS.md §7 says "validate every body and query"; a path param is borderline, and the regex does protect the query.
6. **Nit: two leftover gaps, both acknowledged in the PR.** `JoinRequestButton` gets no `onNotify`, so it shows its own inline notice instead of the app toast. And `ProfileCard` still has its own copy of `initials()`.

What I did not check: I didn't run the tests, type check, lint or build (this skill only reads the diff). I didn't open the mockup PNG to compare layouts, and I didn't read `JoinRequestButton`'s label tests (#10). The test counts and CI status in the PR body are the author's claims and weren't verified.

Nothing was posted to GitHub. This is a draft for you to post or edit.

---

- result: `success`, is_error: `False`
- turns: 8, duration: 61s, cost: $0.61
- permission_denials: `[{"tool_name": "Bash", "tool_use_id": "toolu_01XerM88TsKujQvh5NoPuWni", "tool_input": {"command": "cd /Users/sijiachen/buddyup-hw5-sijia; H=597eef40c614c571ffa09146768b476b86298258; git cat-file -t $H 2>&1; git show $H:src/lib/text/initials.ts 2>&1 | head -20; git log --oneline -3 -- src/lib/text/initials.ts; grep -n -A15 \"model JoinRequest\" prisma/schema.prisma; grep -rn \"activities/{id}\\b\\|/activities/{id}:\" docs/ public/ src/ 2>/dev/null | grep -v requests | head; git log --oneline main -8", "description": "Check initials helper, schema, OpenAPI entry"}}]`


## Checking the review's findings myself (after the run)

I checked v1's code findings against the PR head `597eef4` with `git show`:

| v1 finding | Check | Holds? |
|---|---|---|
| 2. The viewer's seat is never `sun`, and in `lg` `mine` colors seat 0 (the host) | `SeatDots.tsx:32` `return mine && index === 0 ? "mine" : "taken";`. `ActivityDetailContent.tsx` never passes `mine` | Yes |
| 3. "approval order" is really request order | `activities.ts:123` comment "approved members by approval order"; `activities.ts:155` `orderBy: { createdAt: "asc" }` | Yes |
| 4. Host is inferred from `viewerState === null` | `ActivityDetailContent.tsx:121` | Yes |
| CI status "not verified" | `gh pr view 48 --json statusCheckRollup`: 12 SUCCESS, 1 SKIPPED. CI was green, but the skill never looked | It was a real gap |

## What v1 did well

- It followed the steps in order: PR → issue → diff → targeted reads → review in the C.L.E.A.R. format.
- It mapped the acceptance criteria to test files and spotted that the page tests mock `JoinRequestButton`.
- Its code findings were correct (three checked above) and its "What I did not check" paragraph was honest.
- It stayed read-only: no edits, no GitHub writes, and nothing posted.

## Problems found in v1 (these drive v2)

| # | Problem in this run | Evidence |
|---|---|---|
| P1 | **Merged PR got a normal verdict.** It said "Verdict: Approve" for a PR that was already merged, and noted the merge only in a side note. The skill has no step that checks the state first. | Final review, first line |
| P2 | **CI never checked.** "The test counts and CI status in the PR body are the author's claims and weren't verified." The skill has no CI step, so the review relied on the author's word. | Final paragraph; `statusCheckRollup` shows CI was green |
| P3 | **Base, stack and mergeability never checked.** #48 started as a stacked PR (the body says it was "moved off the old base (#41 …)"). v1 didn't look at the base or at `mergeable`, and it didn't list the commits. | Tool call 1 asked for `baseRefName` but the review never used it |
| P4 | **TDD order not checked.** AGENTS.md §4.1 says graders check that failing tests are committed first. v1 never listed the commits (`ccc651f test` → `d331a35 feat` → `597eef4 style`). | No `commits` field read |
| P5 | **Code read from the wrong ref.** Tool calls 6 and 7 ran `Grep` on the worktree, which is `main`, not the PR head. The OpenAPI conclusion ("on `main` now through #18") was correct, but the skill never says which ref the evidence comes from. On an open PR, this would mix up base code and PR code. | Tool calls 6–7 |
| P6 | **Findings had no line numbers and no fixed severity scale.** It gave file names but no `path:line`. It used "Medium/Low/Nit", which the skill never defined, and nothing tied severity to the verdict: a missing P0 E2E (an AGENTS.md §8 Definition of Done item) was "Medium", yet the verdict was "Approve". | Findings list |
| P7 | **One permission denial, one turn wasted.** It packed 6 commands into one Bash call with a shell variable (`H=…; git show $H:src/…`). Claude Code refused it ("A variable in this command can't be checked before it runs"). In zsh, `$H:s…` is also a history modifier. | Tool call 4, `permission_denials` |
