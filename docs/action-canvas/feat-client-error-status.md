# Report invalid requests as such and not as server errors

<!-- canvas-meta: branch=feat/client-error-status; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-client-error-status.png)

## Measure
- Correct errors for invalid requests

## Description
- Requests that are too large or have an invalid address get a matching error
- Goal: errors show whether the request or the server is the problem

## Background
- Issue #19: such requests were answered with "Unexpected error" and logged as server errors

## Added Value
- Problems are found faster
- The log only contains real server errors

## Stakeholders
- Involved: requester
- Affected: people who use the local server or its API

## IT
- Local server (Express): src/server/app.ts

## Critical Success Factors
- Real server errors are still reported and logged

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – a few lines in the error handler
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – only changes error answers

## Required Activities for Implementation
- [x] Use the matching status for invalid requests — AI — next step
- [x] Write tests that fail without the fix — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
