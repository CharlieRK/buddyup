# Individual reflection: Haoran Lyu

*CS6983 P3, BuddyUp · December 2026*

The biggest change in how I think about Claude Code is this: it does what my files say, not what I
mean. Early on I treated `AGENTS.md` as documentation. By the end I treated it as the program. Every
version of it carries a story of a run that went wrong: a stub that answered anonymous requests,
red tests that were never committed, a landing page rewritten for no reason. The fix was never "be
more careful". It was one precise sentence in the rules, and a test or a hook that checks it. When
our `architecture.md` still said "stub auth until #5" weeks after Auth.js shipped, I realised stale
rules are worse than none, because the agent follows them confidently.

The feature that helped me most was skills. `/fix-issue` v1 looked complete, and its first real run
showed that "red" meant "Cannot find module", with zero tests run. v2 is a small diff, and every line
of it came from something I watched fail. My favourite moment of the project was `/fix-issue 15`:
Claude read the `scope:stretch` label, checked it against our timeline and refused to start. It was
following the rulebook over my prompt, which is exactly what I had asked for, just not what I expected.

The most frustrating moments were all of the same kind: something looked done and wasn't. Our AI
review job was green for days while its log said "NOT RUN". When we finally added the key, it failed
in 0.3 seconds with no visible reason. Diagnosing it took three tries on my own laptop. First the
shell variable was empty, because `read -s` never received my paste. Then it held the command
I had just copied instead of the key. Only the third try reached the real answer: the API account had
no credit. None of these were hard problems, but each one hid behind the one before it. Since then I
ask Claude to quote the log line that proves a step ran, and I check what is actually being tested
before I trust a result.

The same lesson applied to writing. When I asked Claude to reconstruct our Sprint 1 standups from git,
the first draft included an entry for a day with no commits and a claim that we met in person. Both
sounded plausible; neither was true. I now read generated project history the way I read generated
code: every claim needs a source.

Working as a pair with two Claude Code sessions worked better than I expected. Sijia's review of my
database PR asked what stopped the integration tests from wiping production, and her re-review found
that the Prisma CLI could still bypass the guard through `DIRECT_DATABASE_URL`. My session had written
both versions confidently. A second human with a second, fresh session saw what neither of us did.
The awkward part was coordination. We stacked PRs on each other's unmerged branches, and every squash
merge turned into a `rebase --onto`. Sending Markdown update files on WeChat, written so the other
person could paste them straight into their own session, was the best habit we built.

If I started again, I would branch only from `main`, merge small PRs daily, set up every CI secret in
week one, and keep standup notes from the first day instead of reconstructing them. Most of all, I
would write the rules earlier and treat them as code from the start: reviewed, tested and kept up to date.
