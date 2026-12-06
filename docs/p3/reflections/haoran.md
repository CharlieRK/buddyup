# Individual reflection: Haoran Lyu

*CS6983 P3, BuddyUp · December 2026*

The biggest change in how I think about Claude Code is this: it does what my files say, not what I
mean. Early on I treated `AGENTS.md` as documentation. By the end I treated it as the program. Every
version of it carries a story of a run that went wrong: a stub that answered anonymous requests, red
tests that were never committed, a landing page rewritten for no reason. The fix was never "be more
careful". It was one precise sentence in the rules, and a test or a hook that checks it. When our
`architecture.md` still said "stub auth until #5" weeks after Auth.js shipped, I realised stale rules
are worse than none, because the agent follows them confidently.

The feature that helped me most was skills. `/fix-issue` v1 looked complete, until its first real run
showed that "red" meant "Cannot find module", with zero tests run. Every line of v2 came from something
I watched fail. My favourite moment was `/fix-issue 15`: Claude read the `scope:stretch` label, checked
it against our timeline and refused to start. It followed the rulebook over my prompt, which is exactly
what I had asked for, just not what I expected.

The most frustrating moments were all the same kind: something looked done and wasn't. Our AI review
job was green for days while its log said "NOT RUN". Once we added the key, it failed in 0.3 seconds
with no visible reason. Finding out why took three tries on my laptop. First the shell variable was
empty, then it held the command I had just copied instead of the key, and only then did the API tell
us the account had no credit. None of it was hard, but each problem hid behind the one before it. Now
I ask Claude to quote the log line that proves a step ran, and I check what a test is actually testing
before I trust it.

The same lesson applied to writing. When I asked Claude to reconstruct our Sprint 1 standups from git,
the first draft included a day with no commits and a meeting that never happened. Both sounded
plausible. I now read generated project history the way I read generated code: every claim needs a
source.

Pairing with two Claude Code sessions worked better than I expected. Sijia's review of my database PR
asked what stopped the integration tests from wiping production, and her re-review found that the
Prisma CLI could still bypass the new guard through `DIRECT_DATABASE_URL`. My session had written both
versions confidently. A second person with a fresh session saw what neither of us did. The awkward part
was coordination: we stacked PRs on each other's unmerged branches, and every squash merge meant
another `rebase --onto`. Our best habit was sending Markdown updates on WeChat, written to be pasted
straight into the other person's session.

If I started again, I would branch only from `main`, merge small PRs daily, set up every CI secret in
week one, and write standups from the first day. Most of all, I would treat the rules as code from the
start: reviewed, tested and kept up to date.
