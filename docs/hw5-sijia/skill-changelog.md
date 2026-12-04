# `/review-pr` changelog (HW5, Sijia Chen)

The full changelog is also at the end of the skill itself:
[`.claude/skills/review-pr/SKILL.md`](../../.claude/skills/review-pr/SKILL.md#changelog).

| Version | Commit | File | Tested on |
|---|---|---|---|
| v1 | `5e46cb3` | [`skill-v1.md`](skill-v1.md) (frozen copy) | PR #48, [`logs/task1-v1.md`](logs/task1-v1.md) |
| v2 | `d97221a` | [`.claude/skills/review-pr/SKILL.md`](../../.claude/skills/review-pr/SKILL.md) | PR #47, [`logs/task2-v2.md`](logs/task2-v2.md) |

See the diff with `git diff 5e46cb3 d97221a -- .claude/skills/review-pr/SKILL.md` (113 insertions, 36 deletions).

## v1 → v2, and whether each change worked

| v1 problem (task 1, PR #48) | v2 change | Result in task 2 (PR #47) |
|---|---|---|
| P1 Merged PR got "Verdict: Approve" | Mode from PR state; retrospective verdict "Would have …" | Fixed: "(retrospective)", "Would have approved, with comments" |
| P2 CI never checked | Read `statusCheckRollup`; failed CI = blocking | Fixed: "12 success, 0 failed, 0 pending", listed by name |
| P3 Base/stack and mergeability ignored | Base, parent PR, `mergeable` step | Partly: step ran ("main, not stacked"), but no open or stacked PR existed to test it fully |
| P4 TDD order not checked | List commits, check test → feat | Fixed: `c534f6e` → `1f26e82` ✓; it also found stale pre-rebase SHAs in the PR body |
| P5 Read `main` instead of the PR head | Read at `headRefOid`; name the ref for any other read | Fixed: all PR files read at `c9e813a`; the one `main` read is labeled |
| P6 No `path:line`; undefined severity; Approve despite missing P0 E2E | Verify each finding with `path:line`; severity table tied to verdict | Fixed for lines (4/4). Severity is still a judgment call (E2E gated in CI → Should-fix) |
| P7 Refused compound command (shell variable) | One command per Bash call, no variables | Fixed: 0 permission denials |

## Ideas for v3 (from the task 2 limitations)

- Define "has E2E" as "runs in CI", so the severity table decides the gated-E2E case.
- Use the GitHub MCP tools (`pull_request_read`, `get_file_contents` at the head SHA) instead of `gh` + `git show`,
  with Bash off. The MCP demo showed that a whole review works this way.
- Use the Playwright MCP for the "mockup / accessibility not checked" gap on UI PRs.
- Try it on an open, stacked PR to exercise the parent-PR and conflict paths.
