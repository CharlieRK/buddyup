# BuddyUp P3: update for Sijia (Thu Dec 3)

From: Haoran (@CharlieRK) · For: Sijia (@Sijia711) and her Claude Code session

This file is meant to be read by you and pasted into Claude Code as context. It lists what changed
since your reviews on #36 and #43, what's waiting for your review, the new timeline, and what your
AI needs to know about the database guard and the Vercel deployment. Nothing here asks you to
change code you're already working on except where it says so.

---

## 1. New timeline (please confirm on Slack)

The P3 deadline is **Wed Dec 16**, not Dec 8. Because you can't work after **Wed Dec 9**:

| Phase | Dates | What |
|---|---|---|
| Sprint 2 (extended) | Nov 29 – **Dec 9** | Web MVP and every required P3 item done, reviewed and merged |
| Stretch | Dec 10 – 13 | `scope:stretch` items, mobile app (Haoran) |
| Polish | Dec 14 – 15 | Deliverables; we submit the evening of **Tue Dec 15** |

Every task in your guide (`docs/p3/handoff-sijia.md`), including your part of the deliverables (T15),
is now due **Dec 9 at the latest**. PR #53 updates AGENTS.md, the PRD, the proposal and your guide
to say this.

---

## 2. Waiting for your review

| PR | What | Notes for the review |
|---|---|---|
| [#36](https://github.com/CharlieRK/buddyup/pull/36) | Prisma client + migrations (#1) | Your change request is addressed, see the reply comment. Head `49c5e0b` |
| [#43](https://github.com/CharlieRK/buddyup/pull/43) | Demo + E2E seed (#20) | Your change request is addressed, see the reply comment. Head `1a6609d`; includes #36's fix |
| [#52](https://github.com/CharlieRK/buddyup/pull/52) | Vercel deployment (#3) | Small: build scripts, Prisma config, docs. Preview build verified |
| [#53](https://github.com/CharlieRK/buddyup/pull/53) | Timeline → Dec 16 (#51) | Docs only; it edits your task guide's due dates |
| [#45](https://github.com/CharlieRK/buddyup/pull/45) → [#47](https://github.com/CharlieRK/buddyup/pull/47) → [#49](https://github.com/CharlieRK/buddyup/pull/49) | Create activity, Explore, TopNav | Ready; stacked on your `feature/4-auth-foundation` (#37) |

Later (still Draft): [#48](https://github.com/CharlieRK/buddyup/pull/48) activity detail (on your #41) → [#50](https://github.com/CharlieRK/buddyup/pull/50) OpenAPI + Swagger UI.

### What changed on #36 and #43 after your reviews

**#36, E1 (blocking), done.** Shared guard `src/lib/test-db/throwaway-database.ts`:
- `assertThrowawayDatabase(env)` refuses an empty or non-Postgres `TEST_DATABASE_URL`, one that
  points at the same host + port + database as `DATABASE_URL` (compared after parsing), and a
  database name without `/test/i`. Messages never contain the URL, host or password.
- `migrateThrowawayDatabase(url)` runs `prisma migrate deploy` and rethrows a generic message, so
  P1000/P1001 details stay out of CI logs (your optional item).
- 9 unit tests, one per refusal, plus one for "no secrets in messages".

**#36, E2, done as a new migration**, not by editing `init`: `@@index([userId, status])` on
`JoinRequest`, migration `20261203181810_join_request_user_status_index`. `init` was already
applied to dev databases, and AGENTS.md forbids editing applied migrations. A test checks the
schema, the new migration and that `init` is unchanged.

**#36, E3, done.** `docs/setup.md` §3: pooled `-pooler` host for the app, direct host for migrations.

**#43, E1, done.** The seed integration test now calls the shared guard first.

**#43, E2, done, with one difference from your example.** `assertSeedAllowed` always refuses
`NODE_ENV` or `VERCEL_ENV` = `production`, needs a Postgres `DATABASE_URL`, and then allows only:
- a loopback host;
- a database name matching `dev|preview|local|test`;
- or `SEED_DATABASE=<host>/<database>` (a `-pooler` host matches its direct host).

**Why host + name instead of name only:** every Neon branch is called `neondb` by default, so
`SEED_DATABASE=neondb` would also match production.

**#43, E3 (optional) and E4.** Answered in the reply comment.

---

## 3. Please do by Dec 9

1. **Retarget #42 to `main`.** Its base is still `claude/confident-meitner-d4btek`, the branch of
   the merged #29, which still exists, so GitHub didn't retarget it. Your whole stack waits on this.
2. **Un-draft your stack in order and address open reviews:** #42 → #37 → #38 → #39 → #40 → #41,
   plus #44.
3. **Review the PRs in section 2.** Approve #36 and #43 together, as you planned.
4. **Your remaining guide tasks** (T12 `/create-pr` skill, T15 your part of the deliverables), now
   due Dec 9.
5. **Agree with Haoran who takes the unowned issues:** #21 CLAUDE.md, #22 hooks, #25 worktrees /
   C.L.E.A.R., #27 README + Mermaid diagram, #28 final deliverables. New: #54 landing page (Haoran).

### Merge order

1. **#52 and #53** can go first: config and docs only.
2. **#36 → #43.**
3. **Your stack:** #42 → #37 → #38 → #39 → #40 → #41 → #44.
4. **Our stack:** after #37 merges, Haoran retargets #45 to `main` and merges #45 → #47 → #49.
   After #41, #48 → #50.

Merging #52 before #36 means #36's migrations are applied to the production database
automatically by the first deploy that contains them.

---

## 4. Notes for your Claude Code session

### Real-database tests (once #36 is on `main`)
- Any new `*.integration.test.ts`, such as your store-bindings concurrency tests from guide §6.5,
  must call this first in `beforeAll`, before any migrate or `deleteMany`:
  ```ts
  import { assertThrowawayDatabase, migrateThrowawayDatabase } from "@/lib/test-db/throwaway-database";

  const url = assertThrowawayDatabase(process.env);
  migrateThrowawayDatabase(url);
  ```
  Don't call `execSync("npx prisma migrate deploy")` yourself.
- **The database name must contain "test".** A Neon branch's database is called `neondb` by
  default, which the guard refuses. On the Neon `test` branch, create a database named, for
  example, `buddyup_test` and point `TEST_DATABASE_URL` at it. A local Postgres `buddyup_test`
  works too.
- Your #44 CI `check-url` lock still applies on GitHub; the guard covers local runs as well.

### Seed (once #43 is on `main`)
- `npm run db:seed` runs only against localhost, a database named for dev/preview/local/test, or
  the one in `SEED_DATABASE` (direct host + `/` + database name). Never set it to production.
- E2E logins still use `E2E_PASSWORD`, which equals the seed password.

### Vercel (#52)
- **Production:** https://buddyup-omega.vercel.app, deployed from `main`. Today it still shows the
  create-next-app page; it changes as features merge.
- **Previews:** every PR gets a preview deployment, and the Vercel bot posts the link on the PR.
- **Build:** `npm ci` (its `postinstall` runs `prisma generate`) → `npm run vercel-build`
  (`prisma migrate deploy && next build`).
- **Variables:** Production and Preview each have only `DATABASE_URL` (Neon pooled),
  `DIRECT_DATABASE_URL` (Neon direct, used by the Prisma CLI) and `AUTH_SECRET`.
  - No `AUTH_URL`: Auth.js trusts the host on Vercel.
  - Never add `SEED_*`, `E2E_*` or `TEST_DATABASE_URL` to Vercel.
- **Databases:** Previews use the Neon `preview` branch; production uses `production`.
  - All PRs share `preview`.
  - If a PR adds a migration and is then closed without merging, tell Haoran to reset `preview`
    from `production`.
- **Access:** the Vercel project is on Haoran's Hobby account, so you can't see build logs.
  - If a preview build fails, ask Haoran for the log.
  - If the bot says a deployment needs authorization, tell Haoran.
- **Likely conflict:** `package.json` gets two new scripts, `postinstall` and `vercel-build`, plus
  `engines.node: 24.x`. If your #44 also changes `scripts`, expect a small conflict when
  rebasing; keep both sides.

### Unchanged rules
- Prisma stays on 7.10.1. Ignore the "update available 8.0.0-rc" notice in build logs.
- Don't put real connection strings, passwords or `AUTH_SECRET` values in PRs, comments, chat or
  Claude Code. Ask Haoran privately if you need one.
