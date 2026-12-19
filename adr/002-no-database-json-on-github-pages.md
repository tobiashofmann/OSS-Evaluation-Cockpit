# ADR-002: No database, JSON files on GitHub Pages

- Status: accepted
- Date: 2026-11-04

## Context
The target runtime is GitHub Pages, which only serves static files. The rules must also run in a GitHub CI pipeline. A database would need a host, an operator and a backup for a small amount of data that changes about once a week.

## Decision
- No database and no hosted backend. Configuration lives in JSON or YAML files in `config/`, results in JSON files in `data/` (ADR-009).
- A CI workflow runs the rules and commits the results. Git is the history.
- The published web app is static and reads the JSON files with `fetch`.
- API tokens never reach the browser or the published site. Only the CI workflow and local runs use them.

## Consequences
- Configuration and results can be reviewed and traced through Git, at the cost of bot commits.
- The published site is read-only. Editing needs the repository or the local server (ADR-007).
