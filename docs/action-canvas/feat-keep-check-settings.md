# Keep unsaved check settings when an evaluation ends

<!-- canvas-meta: branch=feat/keep-check-settings; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-keep-check-settings.png)

## Measure
- Unsaved check settings are kept

## Description
- Changed checks and scoring stay on the Test Project page when an evaluation ends
- Goal: a failed test can be repeated right away

## Background
- Issue #35: the selection was reset to the saved variant, also after a failed test

## Added Value
- No need to enter the settings again after an error

## Stakeholders
- Involved: requester
- Affected: people who test projects with changed checks

## IT
- Test Project page: src/ui/pages/TestProjectPage.vue

## Critical Success Factors
- Without changes, the page still shows the saved variant
- Saving as a variant works as before

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – same approach as on the Variant page
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – only affects reloading on one page

## Required Activities for Implementation
- [x] Keep unsaved changes when data is reloaded — AI — next step
- [x] Check a failed test and saving as a variant in the browser — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
