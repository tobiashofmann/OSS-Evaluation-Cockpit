# Test overview grouped by area, with assumptions and manual tests

<!-- canvas-meta: branch=feat/test-overview; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-test-overview.png)

## Measure
- Test overview grouped by area

## Description
- Group the test table into 28 numbered areas with a matrix at the top
- Describe the 40 tests that are not automated step by step
- List the general assumptions for automated and manual tests
- Goal: see quickly what is tested, where, and what is not automated

## Background
- Issue #40: The test table was one long list of 288 rows in the order they were added, so it gave no overview of what is tested and where

## Added Value
- One matrix shows which parts of the app each area tests
- Manual tests can be repeated by anyone, in the same way
- Manual tests run on a copy, so committed results stay unchanged

## Stakeholders
- Involved: requester
- Affected: People who develop, test or review the app

## IT
- Documentation (docs/test-table.md), part of the VitePress website
- No change to the app, the rules or the automated tests

## Critical Success Factors
- No test of the old table gets lost
- New tests are added to the section of their area (rule in CLAUDE.md)

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 2/5 – many rows, but only documentation
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – no change to program code

## Required Activities for Implementation
- [x] Group the rows and build the matrix — AI — next step
- [x] Write assumptions and manual tests — AI — next step
- [x] Check a sample of the manual tests in Chrome — AI — next step
- [x] Update website, README and CLAUDE.md — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
