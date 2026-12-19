# ADR-012: Time limit for API requests and CI jobs

- Status: accepted
- Date: 2026-11-26

## Context
Our code set no time limit for API requests (only the website check had one). One evaluation stalled for more than 30 minutes with an open, idle connection to GitHub; the cause was not found. A stalled run blocks the local server, which runs one evaluation at a time, and would occupy a CI job until the limit of the platform.

Measured on 230 requests (four projects): median 0.4 s, 99 % below 2.2 s, slowest 2.6 s. GitHub itself ends requests whose processing takes more than 10 seconds.

## Decision
- Every API request has a limit of **30 seconds** per attempt, covering headers and the whole body. `npm run evaluate -- --timeout <seconds>` changes it.
- Waiting because of a rate limit does not count, and a request that ran into the limit is not retried.
- A timeout is a `RequestTimeoutError`, handled like a server error (504): the rule is "not determinable", never "not met". A project that cannot be read at all is "not evaluated". The run continues.
- The limit is one wrapper around `fetch` (`src/providers/timeout.ts`), used by the GitHub and GitLab clients and by the rules that call npm, OSV and Scorecard. The website check (rule19) keeps its own configured limit and guarded fetch.
- CI jobs have `timeout-minutes`: 30 for the evaluation, 15 for the checks and the deployment.

## Consequences
- A single stalled request costs at most 30 seconds.
- Responses are read completely before they are processed.
- Plugin rules that call `fetch` themselves must apply a limit themselves (`ruleFetch` in `src/rules/util.ts`).
- The local server uses the default; it has no option for the limit.
- A large evaluation (many projects and variants) may need a higher job limit.
