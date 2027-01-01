# Keep the run history when a project is added again

<!-- canvas-meta: branch=feat/keep-run-history; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-keep-run-history.png)

## Measure
- Keep the run history of a project

## Description
- Adding or importing a project keeps the runs of result files that already exist
- A damaged result file stops the request before anything is changed
- Goal: no evaluation results disappear when a project is added

## Background
- Issue #12: a project removed from repos.json by hand and added again in the app was shown as not evaluated
- The server reported success, so the loss was easy to miss

## Added Value
- Earlier results and the trend of a project stay visible
- No need to restore result files from Git

## Stakeholders
- Involved: requester
- Affected: people who manage projects with the local server

## IT
- Local server (Express): src/server/app.ts
- Result files: data/projects/<id>/index.json

## Critical Success Factors
- Deleting a project in the app still removes its results
- Damaged files are reported and never overwritten (ADR-016)

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – one function and its callers
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – small change, covered by tests

## Required Activities for Implementation
- [x] Keep existing runs when adding and importing — AI — next step
- [x] Write tests that fail without the fix — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
