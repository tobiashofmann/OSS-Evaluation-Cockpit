# Reject an invalid project list instead of evaluating all projects

<!-- canvas-meta: branch=feat/validate-project-list; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-validate-project-list.png)

## Measure
- Reject an invalid project list

## Description
- An evaluation request with an invalid project list is refused
- Goal: an evaluation runs only for the projects that were asked for

## Background
- Issue #17: a text instead of a list started an evaluation of all projects

## Added Value
- No unwanted runs in the history
- No API quota used by mistake

## Stakeholders
- Involved: requester
- Affected: people and scripts that call the API of the local server directly

## IT
- Local server (Express): src/server/app.ts

## Critical Success Factors
- Requests without a list still evaluate all projects, as before

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – one additional check
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – the app always sends a list

## Required Activities for Implementation
- [x] Check the project list — AI — next step
- [x] Write tests that fail without the fix — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
