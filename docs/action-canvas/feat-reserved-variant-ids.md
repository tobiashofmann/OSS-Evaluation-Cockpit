# Give variants named All, Adhoc or New their own id

<!-- canvas-meta: branch=feat/reserved-variant-ids; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-reserved-variant-ids.png)

## Measure
- Own id for variants with a reserved name

## Description
- Variants named All, Adhoc or New get a free id such as all-2; the name stays
- Variant files with a reserved name are rejected with a clear message
- Goal: every variant works, whatever its name

## Background
- Issue #32: these names led to ids the app uses for something else

## Added Value
- No unexpected evaluation of all variants
- Every variant can be opened, edited and deleted

## Stakeholders
- Involved: requester
- Affected: people who create variants

## IT
- Local server: src/server/app.ts
- Variant files: src/cli/variants.ts, src/core/variants.ts

## Critical Success Factors
- Ids of existing variants do not change

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – one list of reserved ids, used in two places
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – an existing file with such a name must be renamed

## Required Activities for Implementation
- [x] Define the reserved ids — AI — next step
- [x] Use them when creating and loading variants — AI — next step
- [x] Write tests that fail without the fix — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
