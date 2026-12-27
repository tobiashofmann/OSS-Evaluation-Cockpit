# ADR-015: Only main publishes, every push is checked once

- Status: accepted
- Date: 2026-11-27

## Context
A push to `main` ran the checks twice (CI and deployment), pushes to `fix/**` and `chore/**` branches ran none, and a path filter left result files pushed by hand unpublished.

## Decision
- `ci.yml` checks every push to a branch other than `main`.
- `deploy.yml` runs on every push to `main`, without a path filter, and calls `ci.yml` first. So `main` is checked once, then published.
- The deployment job runs only on `main`, also for manual runs.
- Pull requests are checked only if they come from a fork; a branch of this repository is already checked on push.
- The evaluation commits `data/` with a deploy key, because `main` is protected (ADR-017). Such a push starts the deployment like any other. Without the key it pushes with the token of the workflow, which starts no workflow; only then the evaluation calls the deployment itself.

## Consequences
- A push to `main` that changes only documentation publishes the site again.
- Each published commit passed lint, tests and build.
- If `main` moved during an evaluation, the result commit is rebased; a conflict in `data/` fails the job.
