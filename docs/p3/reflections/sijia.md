# Individual reflection: Sijia Chen

*CS6983 P3, BuddyUp · December 2026*

My part of BuddyUp was auth, join requests, reports and admin, the profile page, CI and security
gates, and part of our Claude Code setup. Claude Code wrote most of my code: about 95% by my own
rough estimate, not a measured number. My job was the contracts, the prompts, decisions on review
findings, and checking results before pushing.

The features that helped me most were the two sub-agents, because they gave me a second reader. The
`test-writer` drafted the red commits for six of my features, but I learned to read its tests, not
just count them. One fixture used a default parameter, so the test for "a session without a user id"
never tested that case. The `security-reviewer` had the best catch. On #38, a red commit asked for a
"please wait" message on 429, and the next commit deleted that test. Everything stayed green. The
reviewer saw it in the diff, and I restored the test as a new red commit. The lesson I took from it
is to read a PR's test changes before its code, and I saved that rule to my Claude Code memory.

Skills taught me something similar. I tested `/create-pr` v1 only with a dry run. Its first real run
showed that "No test files found" could pass as success, so v2 fixed that. Then Haoran's review found
it hard-coded him as reviewer, so v3 fixed that. Later he opened #65 with my skill and I opened #61
with his `/fix-issue`, the real test of portability.

What surprised me most was how often "all green" was wrong. All 304 tests passed, but login returned
a 500 on the real dev server because Next.js passes its own `NextRequest` class. And when Haoran ran
my join-request logic against real PostgreSQL, the adapter's conflict error had no `P2034` code, so
my retry never ran. My mocks threw exactly the error I expected. Mocks test my assumptions; the real
database tests whether the assumptions are true. Real-database tests now pass in CI, but they came
late.

Hooks also changed how I think about rules. A sentence in `AGENTS.md` is a request; a hook is a check.
In #56 I added three, with 62 tests. But they have limits: PreToolUse only guards Claude's file
edits, not Bash (reading `.env` is blocked by permissions), and the Stop hook lets Claude stop if it
stops again without new edits, or after three blocks, so it can't loop forever. It is a guardrail, not
a wall.

For collaboration, clear contracts and worktrees worked well. I built the admin dashboard and the
security gates in two worktrees at once, and Haoran bound my stores to the database without touching
my service code. Writer/reviewer with C.L.E.A.R. found real bugs both ways. On #67 our automated AI
review raised an edge case; Haoran wrote a failing test and fixed it, and I did the final human
review. The hard part was our stacked PRs: every squash merge broke the PR above it and dismissed
approvals.

Next time I would test against the real database and a preview deploy in week one, set up CI and
its secrets early, keep PRs small and based on `main`, and write a short standup every evening
instead of reconstructing days later.
