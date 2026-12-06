---
name: rebase-onto-after-squash-merge
description: "When a PR's base branch was squash-merged, replay only the PR's own commits onto main with git rebase --onto, then push --force-with-lease"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 863a7532-b013-4574-b28f-84d096b0fdbd
  modified: 2026-12-06T01:35:09.426Z
---

When the branch a PR is based on has been squash-merged into `main`, move the PR onto `main` with only its own commits:

```sh
git fetch origin
git merge-base <this-branch> origin/<old-base>     # fork point
git log --oneline <fork-point>..<this-branch>      # show what will be replayed
git rebase --onto origin/main <fork-point> <this-branch>
git push --force-with-lease origin <this-branch>
gh pr edit <n> --base main                          # if the PR already exists
```

**Why:** A squash merge puts the parent's commits on `main` under new hashes. A plain `git rebase main` replays the parent's original commits too, which causes conflicts or duplicates them. `--force-with-lease` refuses to overwrite the remote branch if someone else pushed to it since the last fetch; a bare `--force` would overwrite their work.

**How to apply:** This applies to existing PRs as well as new ones. For new ones, `.claude/skills/create-pr/SKILL.md` already recommends it. Show the commits that will be replayed, and get the user's OK before the rebase, the force push and the retarget. If the rebase hits conflicts, stop and show them; don't resolve them alone. After rebasing, run `npx next typegen` and then `npm test && npx tsc --noEmit && npm run lint`.
