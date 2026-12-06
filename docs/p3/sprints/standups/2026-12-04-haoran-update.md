# BuddyUp P3: update for Sijia (Fri Dec 4)

From: Haoran (@CharlieRK) · For: Sijia (@Sijia711) and her Claude Code session

This is what changed since your message about #36, #43, #42, #44 and #56. Paste it into Claude Code as
context if that helps. Everything here was checked against GitHub this morning.

---

## 1. Status of the PRs you mentioned

| PR | Status | What you need to do |
|---|---|---|
| #36 database (#1) | **Merged** to `main` (`7b2623f`) | Nothing |
| #43 seed (#20) | Your approval was **dismissed**: see below | **Re-approve.** Only the merge commit `bf1a1e4` is new |
| #56 hooks (#22) | **Approved** by me, with 3 small notes in the review | Notes optional, see §3 |
| #44 CI gates | I see your 4 fix commits (`fdd9128` … `ecf6dd0`), matching my 3 points | Nothing yet; I re-review after your rebase |
| #42 MCP + agents | **No new commits since Dec 2** (head still `111d00f`), and the base is still `claude/confident-meitner-d4btek` | Push the fixes you mentioned, and retarget to `main` |
| #55 `/fix-issue` skill (#23) | Waiting for your review | Review it. It's one file, `.claude/skills/fix-issue/SKILL.md`, in two commits (v1 → v2) |

**Why #43 lost your approval.** #36 was squash-merged, so #43's branch still had #36's original
commits. Merging `main` into it gave two small conflicts, in `.env.example` and `docs/setup.md`. Both
were the seed sections that only #43 adds. I kept #43's side, and the diff against `main` is now only
the 15 seed files. Branch protection dismisses approvals on every push. The checks are green:
- `npm test`, `tsc` and lint pass.
- The real-database run passes 11/11.

---

## 2. Your stack rebase: what to expect now

`main` now has #52 (Vercel), #53 (timeline) and #36 (database), and #43 will follow soon. When you
rebase #42 → #37 → … → #41:
- **The `#36` content will already be on `main`.** If git asks you about `src/lib/db.ts`,
  `prisma/migrations/**`, `src/lib/test-db/**` or `src/lib/database-url.ts`, take `main`'s version.
- **`package.json`:** keep both sides.
  - `main` has `postinstall`, `vercel-build`, `engines.node`, `@prisma/adapter-pg` and (from #43)
    the `db:seed` script (its command is in `prisma7.config.ts`).
  - Your side has the CI and format scripts.
  - Regenerate `package-lock.json` with `npm install --package-lock-only` instead of hand-merging it.
- **`.env.example` and `docs/setup.md`:** keep both sides. `main` has `DIRECT_DATABASE_URL`,
  `TEST_DATABASE_URL`, `SEED_*` and `E2E_*`, plus the setup §3 and §8 text.
- **`.claude/settings.json`:** #56 adds `hooks` and your `bcdd1a3` (#44 chain) adds `permissions`.
  The second one to merge must keep **both keys in one file**. "Take ours" would drop one of them.
- **#37 user store:** please cherry-pick `557a5f6` (red) and `9504379` (green) when you rebase #37,
  as agreed. They make sign-up and log-in work against the real database. Both commits are on
  `origin/chore/1-db-integration`.

---

## 3. My review notes on #56 (approved, nothing blocking)

1. The `.claude/settings.json` conflict with your #44 chain (above).
2. `npm run test:hooks` isn't run in CI. Add a step, or add `.claude/hooks/*.test.mjs` to
   `test:scripts` in #44.
3. After a failed Stop-hook run, the hook saves `roots: []`. If Claude then stops again without
   editing anything, the stop goes through without re-running the tests. That works as loop
   protection, but `docs/claude-hooks.md` should say so.

On my machine the hook tests gave 61 passed and 1 skipped. The skipped one is the case-insensitive
migration-path test, which skips on Linux. Your PR says 62 pass, presumably on macOS. A footnote
would avoid confusion.

---

## 4. New: the 4 stores are bound to the database (branch `chore/1-store-bindings`)

As agreed in Q2, I bound **join requests, reports, admin and profile** to the real database. I
haven't opened a PR yet, because it depends on your stack.

**Where it sits.** The branch starts from your `feature/6-user-profile` (#41, `9d86203`) and adds
three commits:
1. `ff0d734`: a cherry-pick of the merged #36, so `lib/db.ts` exists. It disappears when the branch
   is rebased onto `main`.
2. `cae9f4b`: `test(db)`, the failing tests.
3. `d42bc78`: `feat(db)`, the bindings.

**What changed in your files.** Only the bottom of each `*-store.ts`. The `TODO(#1)` sketch and the
throwing `getXStore()` are replaced by:
- `createXStore(client)`, which takes a Prisma client;
- `getXStore()`, which returns a store bound to `lib/db`.

The types and contract comments at the top are unchanged. The service files are not touched. A new
file, `src/lib/db-errors.ts`, holds `isPrismaCode` and `TRANSACTION_LIMITS` (`maxWait` 5s,
`timeout` 10s).

**One place I didn't follow the sketch.** The join-request sketch set `createdAt: new Date()` when
reopening a withdrawn request. Your contract point 5 and `join-requests.hardening.test.ts` say to
keep the original `createdAt`, so the binding doesn't touch it, and a unit test checks that.

**Tests.**
- **Unit:** the 4 old "fails closed until the database exists" tests are replaced, because this
  change ends that behaviour. "Fails closed without `DATABASE_URL`" is still tested, by re-importing
  `lib/db` with the variable empty.
- **New `src/lib/services/stores.integration.test.ts`:** runs your services against a real
  throwaway Postgres, using `assertThrowawayDatabase` first. 15 tests, including every concurrency
  case your contracts ask for:
  - two approvals for the last spot → one `APPROVED`, one 409, activity `FULL`;
  - two identical requests → one row, one 409;
  - two requests at 19 pending → exactly 20 pending;
  - two identical reports → one row, one 409;
  - two admins resolving one report → only the winner's action happened;
  - activity removal racing an approval → a valid serial outcome (never `FULL` with an actioned
    report).
- **Results:** 15/15, five runs in a row. Full suite: 1339 passed, 20 skipped; `tsc` and lint clean.
- **Mutation check:** switching the Serializable transactions to ReadCommitted makes the
  "20 pending" test fail, so the tests can detect a lost isolation level. The approval race stays
  safe even under ReadCommitted, because `markActivityFull` is compare-and-set.

**What I need from you.**
- **Until your stack is merged, please tell me before you change the bottom half of the 4
  `*-store.ts` files**, so we don't both edit the binding.
- After you rebase #41, I'll rebase this branch onto it, or onto `main` once #41 merges, and open
  the PR. You don't need to do anything with the branch.

**Follow-ups, not in this branch.**
- Your contract says a timed-out interactive transaction (P2028) should be retried as 409/503.
  `isSerializationFailure` doesn't include it yet. I'll open a small issue unless you want to take
  it.
- Activity cancel and edit (#8/#9) don't exist yet. When they do, they must run Serializable too
  (your contract point 4).

---

## 5. Also ready on my side (no PR yet)

- `docs/27-readme`: the new README, with the Mermaid architecture diagram. I'll open it after #42
  merges, using your `/create-pr`, as planned.
- `docs/21-dod-security`: AGENTS.md §8 gains 5 security items. This touches the changelog right
  after §8, so expect a one-line conflict if your rebase also edits the changelog. Keep both sides.

---

## 6. Vercel previews are open to you now

- I turned off Vercel Authentication for **preview** deployments, so you can open the preview link
  the Vercel bot posts on each PR without a Vercel account. Production is unchanged.
- Previews use the Neon `preview` database, which has no real user data. Still, don't post preview
  links outside the team.
- You still don't need Neon access. Use local Postgres or CI's `buddyup_test`. If a preview build
  fails, ask me for the log.

---

## 7. Order from here

1. You re-approve #43 → Haoran merges it.
2. You push #42's fixes, retarget it to `main`, and rebase your stack in order. Tell me on Slack
   before you start.
3. In parallel: you review #55; Haoran merges #56 once you confirm how `.claude/settings.json` will be combined.
4. After #41 is rebased: I rebase `chore/1-store-bindings` and open its PR for your review.
5. After #37 merges: I retarget #45 → #47 → #49 to `main`.
