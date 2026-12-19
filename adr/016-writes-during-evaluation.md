# ADR-016: The local server writes one request at a time and not during an evaluation

- Status: accepted
- Date: 2026-11-27

## Context
An evaluation reads projects and variants when it starts and writes result files until it ends. A project added during a run was missing from the index afterwards, a deleted one came back, and parallel write requests failed because they shared one temp file.

## Decision
- Write requests of the local server run one after the other.
- While an evaluation runs, changes to projects, tags, runs and variants are rejected with HTTP 409 `busy`. Project notes stay editable: an evaluation does not touch them.
- Files are written to a temp file with a unique name and then renamed.
- A damaged result file is an error and is never treated as missing, because the next write would replace its history. An evaluation checks all summaries before the first API call.

Waiting for the evaluation instead of rejecting was not chosen: a run takes minutes, and a request that hangs that long helps nobody.

## Consequences
- The user retries a change after the run.
- The queue and the check exist only inside one server process. `npm run evaluate` (or a second server) writing the same folders at the same time is still not protected.
