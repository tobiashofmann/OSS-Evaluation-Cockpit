# Stop an evaluation when a token is rejected

<!-- canvas-meta: branch=feat/fail-on-rejected-token; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-fail-on-rejected-token.png)

## Measure
- Failed run for a rejected token

## Description
- A wrong or expired token stops the evaluation before results are written
- A run in which no project could be read counts as failed
- Goal: nobody publishes an empty dashboard without noticing

## Background
- Issue #31: with an expired token the run was successful and every project was "Not Evaluated"

## Added Value
- The workflow turns red when the token has to be renewed
- The last good results stay online

## Stakeholders
- Involved: requester
- Affected: people who run evaluations, readers of the published dashboard

## IT
- Evaluation and command line: src/cli/evaluate.ts, src/cli/main.ts
- GitHub workflow: .github/workflows/evaluate.yml (unchanged)

## Critical Success Factors
- One project that cannot be read still does not stop the others

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 2/5 – token check before the first project
- Cost: 1/5 – no licenses or infrastructure
- Risk: 2/5 – runs that were green before can now fail

## Required Activities for Implementation
- [x] Check each token before the run — AI — next step
- [x] Fail a run in which no project could be read — AI — next step
- [x] Update the token guide — AI — next step
- [x] Write tests that fail without the fix — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
