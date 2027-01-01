# Always show the results of the selected test run

<!-- canvas-meta: branch=feat/run-page-stale-results; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-run-page-stale-results.png)

## Measure
- Matching results on the Test Run page

## Description
- Late answers for a run that is no longer shown are dropped
- Goal: header and results always belong to the same run

## Background
- Issue #34: when switching quickly, the results of another run could appear

## Added Value
- No wrong results on the page
- Run Again and Save as Variant use the right settings

## Stakeholders
- Involved: requester
- Affected: people who compare test runs

## IT
- Test Run page: src/ui/pages/RunPage.vue

## Critical Success Factors
- Normal switching between runs works as before

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – same approach as on the project page
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – only affects loading on one page

## Required Activities for Implementation
- [x] Drop outdated answers for results and project — AI — next step
- [x] Check the page in the browser with a delayed file — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
