# ADR-017: Code that runs npm packages has no write access

- Status: accepted
- Date: 2026-11-27

## Context
The `evaluate` job of `.github/workflows/evaluate.yml` ran `npm ci`, every rule and every plugin rule (`pluginRules`) with `contents: write`. `actions/checkout` left that token in `.git/config`, and without the secret `EVAL_GITHUB_TOKEN` the same write token was passed to the rules as `token`. One compromised npm package or plugin rule could therefore push code to `main`, and the deployment that follows would publish it.

## Decision
- The workflow has two jobs. `evaluate` has `contents: read`, checks out without stored credentials (`persist-credentials: false`), runs the rules and uploads `data/` as an artifact.
- `commit` has `contents: write` and runs no npm code: it replaces `data/` with the artifact, commits and pushes. Files that the evaluation removed (old runs) are removed in the commit as well.
- `commit` accepts only regular `.json` and `.md` files in the artifact. Any other file, or a link, fails the job, so the evaluation cannot add a page or script to the published site.
- `main` is protected: changes need a pull request. The result commit is the only exception. `commit` pushes with a deploy key (secret `EVAL_DEPLOY_KEY`) that is on the bypass list of the ruleset. GitHub does not accept its own Actions app on that list in a personal repository.
- Only the checkout of `commit` gets the key. It is a secret of the environment `evaluation-commit`, which only `main` may use; a repository secret could be read by a changed workflow on any branch. Without the secret, the job pushes with its own token, so a copy of the repository without a protected `main` works without a key.
- The site is published after `commit` (ADR-015).

- Actions are pinned to commit SHAs (the version is in a comment), because a tag can be moved to other code.
- The deployment follows the same idea: `build` runs the npm code and can only read, `deploy` publishes the finished artifact and runs no npm code.

## Options considered
- **Keep one job, only set `persist-credentials: false`.** Smaller change, but the job token still has write access and reaches the rules as `token` when `EVAL_GITHUB_TOKEN` is missing.
- **Keep one job, push with a deploy key.** Removes the write token from the job, but still runs npm code next to the key.
- **Two jobs with an artifact (chosen).** The code that reads untrusted data from other repositories and the code that can write never share a job.
- **A pull request for each result commit.** Needs no exception for `main`, but somebody has to merge after every evaluation before the results are visible.

## Consequences
- Code that runs during the evaluation can no longer push to the repository. Through the artifact it can only change result data, in JSON or Markdown, which the app shows as text or escaped Markdown.
- Limits that remain: the `evaluate` job still holds `EVAL_GITHUB_TOKEN` and `EVAL_GITLAB_TOKEN`, so a compromised dependency could read and send them out (keep their scopes read-only). A compromised build dependency could still put changed content into the published site, but it gets no token that can publish.
- The deploy key does not expire and can push to `main` past the protection. Only a workflow on `main` can use it, and changing that needs a merged pull request. If it leaks, delete it under **Settings → Deploy keys** and create a new one.
- A run uploads one short-lived artifact (kept for one day).
