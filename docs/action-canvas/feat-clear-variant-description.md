# Allow removing the description of a variant

<!-- canvas-meta: branch=feat/clear-variant-description; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-clear-variant-description.png)

## Measure
- Removable variant description

## Description
- An empty description is saved as empty
- Goal: the app saves what the user sees

## Background
- Issue #33: the app reported success, but the old description came back

## Added Value
- Outdated descriptions can be removed in the app

## Stakeholders
- Involved: requester
- Affected: people who edit variants

## IT
- Variant page: src/ui/pages/VariantPage.vue

## Critical Success Factors
- Other requests that do not send a description keep it

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – one line
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – only affects saving a variant

## Required Activities for Implementation
- [x] Send the empty description — AI — next step
- [x] Write a test for the server behavior — AI — next step
- [x] Check the page in the browser — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
