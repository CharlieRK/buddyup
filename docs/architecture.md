# Architecture

Split out of `AGENTS.md` section 2 (#21) and imported by `CLAUDE.md`. The subsections keep their
`AGENTS.md` numbers, so references such as "AGENTS.md §2.2" in code comments and skills still
point here.

## 2.1 Folder structure

```
src/
  app/
    page.tsx                      # Landing (public)
    (auth)/login/page.tsx         # Log in
    (auth)/signup/page.tsx        # Sign up
    (main)/layout.tsx             # Signed-in shell with <TopNav />
    (main)/explore/page.tsx
    (main)/activities/new/page.tsx
    (main)/activities/[id]/page.tsx
    (main)/activities/[id]/requests/page.tsx
    (main)/me/activities/page.tsx
    (main)/profile/page.tsx
    admin/page.tsx                # Admin only
    api/v1/<resource>/route.ts    # Public REST API (Section 2.3)
  components/
    ui/                           # Generic building blocks: Button, Field, Chip, SegmentedControl, Avatar, Toast
    layout/                       # TopNav, PageHeader
    activities/                   # ActivityCard, SeatDots, CreateActivityForm, ActivityPreviewCard, ...
    auth/                         # SignupForm, LoginForm
  lib/
    db.ts                         # The ONLY place that creates the Prisma client
    auth/session.ts               # getCurrentUser(), requireUser(), requireAdmin()
    auth/password.ts              # hashPassword(), verifyPassword()
    validation/<resource>.ts      # Zod schemas shared by client and server
    services/<resource>.ts        # Business logic (capacity rules, status changes) — no HTTP here
    api/responses.ts              # ok(), created(), errorResponse() helpers
    constants/categories.ts       # Category enum ↔ label ↔ color mapping
e2e/<feature>.spec.ts             # Playwright tests
mobile/                           # Stretch: Expo app (own package.json); talks to /api/v1 only, never to the DB
prisma/schema.prisma              # Data model (PRD section 8)
docs/                             # PRD, mockups, decisions, HW write-ups
```

Create folders as features need them; don't add empty placeholder files.

## 2.2 Layering rules

```
Page / Component  ──fetch──▶  /api/v1 route handler  ──▶  service  ──▶  lib/db (Prisma)
       │                              │
       └── Server Components may call services directly for reads
```

- **Route handlers are thin**, always in this order: check auth (`requireUser()` / `requireAdmin()`)
  → rate limit where the route has one → read the body with `readJsonBody()` (Content-Type and size
  cap) → parse with the Zod schema → call a service → return a response with the helpers in
  `lib/api/responses.ts`.
- **Services hold the rules** (e.g., "host counts as first member", "can't approve when full")
  and take plain typed inputs. They never read `Request` or cookies.
- **All mutations go through the REST API** (`/api/v1`), not Server Actions. The API is a P2
  requirement and will be reused by future iOS/Android clients.
- **Server Components by default.** Add `"use client"` only to components that need state,
  effects, or event handlers, and keep those components small.
- **Auth is Auth.js** (`src/auth.ts`, JWT sessions; the #5 stub is gone). Read the user only through
  `lib/auth/session.ts`: `getCurrentUser()` re-reads the account from the database on every request
  and returns `null` for a missing, suspended or deleted one; `requireUser()` throws `HttpError(401)`
  and `requireAdmin()` adds `HttpError(403)` for a non-admin. Never take the role from the token and
  never hard-code a signed-in user.
- **Check auth first** in route handlers (before parsing the body), and every route test file
  includes a "returns 401 when not signed in" case. Route tests mock `@/lib/db`; tests against a
  real database follow `docs/testing.md` §4.2.

## 2.3 API conventions

- Base path `/api/v1`. Endpoints and methods are listed in `docs/PRD.md` section 9. Exception:
  Auth.js owns `/api/auth/*` (`src/app/api/auth/[...nextauth]/route.ts`); don't add routes there.
- JSON only. Dates are ISO 8601 strings in UTC.
- Success: `{ "data": ... }` with `200` (read/update) or `201` (create).
- Error: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "fields": { "title": ["..."] } } }`.
- Status codes: `400` invalid input (including a body over the route's size cap: "The request is
  too large.", never `413`), `401` not signed in, `403` not allowed, `404` not found, `409` conflict
  (duplicate request, activity full), `429` rate limited (with `Retry-After`), `500` unexpected
  (generic message, never the internal error text).
- Every new or changed endpoint updates the OpenAPI spec (issue #18) in the same PR.
