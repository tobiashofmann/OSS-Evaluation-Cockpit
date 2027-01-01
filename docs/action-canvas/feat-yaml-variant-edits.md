# Keep changes to variants that are stored as YAML

<!-- canvas-meta: branch=feat/yaml-variant-edits; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-yaml-variant-edits.png)

## Measure
- Keep changes to YAML variants

## Description
- Saving a YAML variant in the app replaces its file with a JSON file
- Deleting a variant removes its file in every supported format
- Goal: what the app reports as saved or deleted is really saved or deleted

## Background
- Issue #13: changes to YAML variants were lost although the server reported success
- Variants are read from JSON and YAML, but only JSON was written and deleted

## Added Value
- Variants written by hand can be edited in the app
- No second, outdated file for the same variant

## Stakeholders
- Involved: requester
- Affected: people who write variants as YAML and use the local server

## IT
- Variant files: config/variants, src/cli/variants.ts
- Local server (Express): src/server/app.ts uses these functions

## Critical Success Factors
- The YAML file is removed only after the JSON file is written
- Users know that YAML comments are lost (README)

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – two functions in one file
- Cost: 1/5 – no licenses or infrastructure
- Risk: 2/5 – replaces hand-written files; comments are lost

## Required Activities for Implementation
- [x] Save and delete YAML variants correctly — AI — next step
- [x] Write tests that fail without the fix — AI — next step
- [x] Describe the behaviour in the README — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
