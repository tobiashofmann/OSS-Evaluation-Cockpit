# ADR-005: Octokit for GitHub, a small HTTP client for GitLab

- Status: accepted
- Date: 2026-11-04

## Context
One evaluation sends many API requests per project. They have to respect rate limits, follow pages and, for some rules, use GraphQL. Without a token GitHub allows only 60 requests per hour and no GraphQL, so a token is required.

## Decision
- **GitHub: Octokit** (`@octokit/core` with the throttling and pagination plugins). It is GitHub's own client and handles rate limits, pagination, GraphQL and the endpoints of GitHub Enterprise Server. We would otherwise write and maintain this ourselves.
- Only the core and two plugins are used, not the full `octokit` package. The `retry` plugin is left out, because it would repeat server errors and delay their report.
- **GitLab: our own `HttpClient`** (`src/providers/http.ts`) on top of `fetch`. Few endpoints are needed, so retry and pagination in one small file are enough and save a dependency.
- Both sit behind the `RepoProvider` interface (ADR-003). Rules do not know which client is used, and a client can be replaced without touching a rule.
- Both report errors as `HttpError` with the same meaning: 404 = not met; 401, 403, 429 and 5xx = not determinable.

## Consequences
- Adds three `@octokit/*` dependencies.
- The throttling plugin spaces Search API calls by two seconds and waits for rate limits, so a run can take longer instead of failing.
- How to create the token: `docs/GITHUB-TOKEN.md`.
