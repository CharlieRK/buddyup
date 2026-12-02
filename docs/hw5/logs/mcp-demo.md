# MCP demo log: Playwright MCP checks the create activity page on desktop and mobile

**Date:** 2026-12-01 (US Eastern)
**Task:** issue #7 (US-04, create activity). Use the Playwright MCP server to open the real page in
a desktop and a mobile viewport, find a problem, fix it test-first, and verify the fix the same way.

## Where this ran, and why

- **MCP server:** `playwright` → `npx -y @playwright/mcp@0.0.86 --isolated`.
  On the Mac it was added with `claude mcp add --scope user` and shown connected in `/mcp`
  (`screenshots/13-mcp-add.png`, `14-mcp-connected.png`). The repo's `.mcp.json` (from #24) defines the
  same server, so any Claude Code session opened in the repo gets it.
- **Session:** the demo ran in a **Claude Code cloud session** on the same repo, not in the Mac
  terminal. The Mac's Claude Code hit its individual spend limit right after `/mcp` (it resets after
  the HW5 deadline, and the organization doesn't allow limit increases). The cloud session loaded the
  same Playwright server from `.mcp.json`. This log is written from that session's actual tool calls
  and results; `/export` isn't available there.
- **App:** branch `chore/1-db-integration` (the #7 UI on top of Sijia's #4/#5 auth, plus the #1
  database). Database: a throwaway PostgreSQL 16 inside the cloud container with the repo's migration
  applied, and a container-only `AUTH_SECRET`. No real credentials were used.

## 1. Desktop, 1280×800: sign up, sign in, open the page

| MCP tool | What happened |
|---|---|
| `browser_resize` 1280×800, `browser_navigate` `/signup` | Sign-up page rendered |
| `browser_snapshot` | Found the Name, School email and Password inputs by their labels |
| `browser_fill_form`, `browser_click` "Create account" | Account `hw5-demo@northeastern.edu` created (container database only). Redirected to `/profile`, which is a 404 here because #6 lives on another branch |
| `browser_navigate` `/activities/new` | Stayed on `/activities/new` instead of being sent to `/login`, so the session was real: Sijia's `requirePageUser()` re-read the user from the database |
| `browser_take_screenshot` | `screenshots/15-mcp-desktop.png`: two columns, preview card on the right, as in mockup 06 |

The browser console (written by the MCP server) also showed a Next.js Cache Components error:
`Route "/activities/new": … connection() accessed outside of <Suspense>`, from
`NewActivityPage → requirePageUser → getCurrentUser`. Unit tests can't see this.

## 2. Mobile, 390×844: measure

`browser_resize` 390×844, then one `browser_evaluate` that measured the live page:

| Check | Result |
|---|---|
| Horizontal overflow (`scrollWidth` vs `clientWidth`) | 390 vs 390: none |
| Interactive elements under 44×44 px (`getBoundingClientRect`) | 0 of 15 |
| Preview card position | Above the form (top 144 px vs form 442 px), as planned for mobile |

Then `browser_click` "Post activity" on the empty form and a second `browser_evaluate` that read
each input's `aria-invalid`, its `aria-describedby` message, and where that message sits:

| Field | Value | `aria-invalid` | Error under it |
|---|---|---|---|
| What are you doing? | empty | true | "Add a title." |
| **Date** | **empty** | **none** | **none** |
| **Time** | **18:00 (default)** | **true** | **"Pick a start time."** |
| Where | empty | true | "Add where you'll meet." |

`browser_take_screenshot` → `screenshots/16-mcp-mobile-before.png`.

## 3. Problems found (listed before fixing anything)

1. **Fix now (US-04 AC3, accessibility).** With an empty date, the error lands on the Time field,
   which is already filled. The user is told the wrong field is wrong, and Date has no `aria-invalid`,
   so a screen reader says nothing on the field that needs fixing.
2. **Recorded, left for P3.** The Cache Components console error above. It doesn't break the page,
   but it goes against the `cacheComponents` setting AGENTS.md §1 calls out.
3. Not a problem: the orange "2 Insights" pill bottom-left is the Next.js dev overlay.

The user chose to fix problem 1 only.

## 4. Fix, test-first, on `feature/7-create-activity-ui`

| Commit | What |
|---|---|
| `d737c83` test | Two existing tests encoded the bug (expected "Pick a start time." on Time for an empty date). Corrected, not weakened, plus a new "cleared time" case. Run: **4 failed on assertions, 21 passed** |
| `23061bd` fix | `validateActivityForm` gives a missing date "Pick a date." and a missing time "Pick a time."; the form shows each under its own input. Verify: 397 tests pass, `tsc` and `lint` clean |
| `14fbe66` test(e2e) | The gated E2E spec had the same wrong expectation. It had never run (it needs a database), so the fix missed it until the E2E suite was run against the database (section 6) |

## 5. Verify again with MCP, 390×844

Reloaded `/activities/new`, `browser_click` "Post activity", same `browser_evaluate`:

| Field | Value | `aria-invalid` | Error under it |
|---|---|---|---|
| What are you doing? | empty | true | "Add a title." |
| **Date** | empty | **true** | **"Pick a date."** (6 px below) |
| **Time** | 18:00 | **none** | **none** |
| Where | empty | true | "Add where you'll meet." |

No overflow, 0 small targets. `screenshots/17-mcp-mobile-after.png`.

Then the happy path on mobile: `browser_fill_form` (title "HW5 demo pickup basketball", date
2026-12-10, "Marino Center"), `browser_click` "Post activity" → redirected to
`/activities/cmx5jzn9g0001vw7dn56l54sw` (404 until #9, as the code's `TODO(#9)` says). The database
had the row:

```
cmx5jzn9g0001vw7dn56l54sw | HW5 demo pickup basketball | SPORTS | 4 | Marino Center | 2026-12-10 18:00 UTC | hw5-demo@northeastern.edu
```

So the whole chain worked: form → `POST /api/v1/activities` → service → Prisma → Postgres, with the
real Auth.js session.

## 6. Bonus: the gated E2E suite against the database

With a database available, `E2E_DATABASE=1 npm run test:e2e` (both projects) ran the specs that
task 2 had to skip:

- **17 passed, 15 failed.** One failure was the stale E2E expectation from section 4 (fixed in
  `14fbe66`). The other 14 all stopped on `/signup`: every spec signs up a new user from the same IP,
  and Sijia's sign-up rate limit (5 per IP per window, covered by her unit tests) rejects the rest.
  That is a test-design issue to raise with her, not a #7 bug, so her rate limiter wasn't touched.
- After the E2E fix and a server restart: the inline-errors spec **passed on desktop and mobile**.

Container note: the repo's Playwright looked for `chromium_headless_shell-1248`, but this container
ships `-1243`. A scratch config outside the repo pointed it at the preinstalled Chromium.

## What MCP made possible

- Claude measured the **rendered** page: real pixel sizes, real overflow, where an error message
  actually sits relative to its input. The bug in problem 1 passed every unit test, because the tests
  checked what the code did, not whether it was the right field.
- Claude read the **browser console** and found the Cache Components error, which no test reports.
- Claude drove a real sign-up, sign-in and post through the UI and checked the database row, so the
  demo covered auth, API, service and database together.

## Things the session ignored on purpose

`next dev` printed "run `next upgrade --agent=…`" and exited on first start. That instruction came
from tool output, not from the user, and AGENTS.md pins Next.js, so the server was simply started
again.
