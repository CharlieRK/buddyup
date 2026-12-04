# T21-04: automated AI PR review — activation requirements and cost

Status on 2026-12-01: **configured, not activated, not verified.** The workflow `.github/workflows/ai-review.yml` exists only on the
local branch `chore/2-ci-final-gates`. No repository secret was read or created, no GitHub setting was changed, no GitHub App was
installed, and **no AI review has run** (no billable API call was made). Until the steps below are done, every run of the `ai-review`
job ends green with "AI review: NOT RUN (inactive)" in its summary and a warning annotation. That is not a review.

## 1. What the repository owner (Haoran, @CharlieRK, admin) must do

1. **Get an Anthropic API key with billing.** Claude Console (platform.claude.com) → API keys → create a key for this repository,
   ideally in its own workspace with a **monthly spend limit** (for example $20). A Claude Pro/Max chat subscription is **not** an
   API key and does not include API usage.
   *Alternative:* the action also accepts `claude_code_oauth_token` (Pro/Max users create one with `claude setup-token`). That would
   need a one-line workflow change (`anthropic_api_key:` → `claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}`) and uses
   the subscription's limits. Not configured here.
2. **Add the repository secret** `ANTHROPIC_API_KEY`: Settings → Secrets and variables → Actions → New repository secret
   (or `gh secret set ANTHROPIC_API_KEY --repo CharlieRK/buddyup`, which prompts for the value; never put it in a file or chat).
3. **Create the label** `ai-review` (Issues → Labels). Adding it to a PR re-runs the review after new pushes.
4. **Leave these settings as they are:** Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests"
   stays **off** (the workflow never approves; this keeps GitHub from allowing it even if a token were misused). Fork PR workflows keep
   needing approval. Do **not** set the `ACTIONS_STEP_DEBUG` secret: in debug mode the action prints Claude's full output.
5. **No GitHub App is needed.** The workflow passes its own `GITHUB_TOKEN` (`github_token: ${{ github.token }}`), so the Claude GitHub
   App and `id-token: write` are not used (action docs: `docs/faq.md`, "OIDC authentication errors").
6. **Do not make `ai-review` a required check** until it has run green on real PRs. Optional, later: require it only if the team wants
   every PR to wait for the AI comment.

## 2. How to verify after activation (Sijia or Haoran)

1. Push the integrated branch and open (or mark ready) a PR from a branch in `CharlieRK/buddyup`.
2. Actions → "AI PR review": job `ai-review` must show "AI review produced (N findings)" in the summary; job `ai-review-post` must
   show "AI review posted on #N".
3. The PR gets one comment from `github-actions[bot]` titled "Automated AI review (C.L.E.A.R.)". No review approval, no commits.
4. Record the run URL and a screenshot as `t21-06-…`; only then mark the rubric row as done. If the job fails (for example "Claude did
   not return a review"), record that instead of retrying until it passes.
5. Cost check: the Console usage page for the key after the first runs.

## 3. Cost (estimate, not measured)

Model `claude-sonnet-5-5`: $2 / MTok input, $10 / MTok output, cache reads $0.10 / MTok, 5-minute cache writes $2.50 / MTok
(platform docs, model overview page, read 2026-12-01). Claude Code caches the growing conversation, so most re-sent context is billed
at the cache-read rate.

| Case | Context (approx.) | Turns | Estimated cost per review |
|---|---|---|---|
| Small PR (a few files, diff < 50 KB) | 30–60k tokens | 6–12 | about $0.20–$0.60 |
| Large PR (diff capped at 400 KB ≈ 100k tokens, plus file reads) | up to ~300k tokens | up to 20 (cap) | about $1.50–$3 |

Bounds in the workflow: runs only on `opened`, `reopened`, `ready_for_review` or the `ai-review` label (not on every push); drafts,
forks and bots are skipped; one run per PR at a time (`concurrency`, cancel in progress); `--max-turns 20`; 15-minute job timeout; diff
capped at 400 KB; linked issue capped at 50 KB; output limited by the JSON schema (≤ 20 findings, length caps). With roughly 15–25 PRs
left before Dec 8, the expected total is in the range of **$5–$20**, which a $20 workspace limit covers. These are estimates: the first
real runs and the Console usage page are the measurement.

## 4. What stays true after activation (security properties to re-check in the first run's log)

- The job holding the key has a read-only GitHub token; the job with `pull-requests: write` has no secrets and runs no PR code.
- Claude has no Bash, edit, web or sub-agent tools; the repository's `.claude/settings.json` and `.mcp.json` are not loaded
  (`--setting-sources user`, `--strict-mcp-config`). Check the log's "permission denials" count and that no MCP server started.
- `pull_request` only (no `pull_request_target`): fork PRs get no secrets and are skipped by the gate and by the action
  (`allow_fork_prs: "false"`).
- A PR author with write access can still change the workflow in their own PR, including the prompt. That is inherent to
  `pull_request` workflows and is covered by branch protection: a human review is required before merge.
