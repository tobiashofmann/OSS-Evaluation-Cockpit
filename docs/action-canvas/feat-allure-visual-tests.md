# Visual tests in the Allure report of the website

<!-- canvas-meta: branch=feat/allure-visual-tests; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-allure-visual-tests.png)

## Measure
- Visual tests in the Allure report

## Description
- Add the results of the 17 visual tests to the Allure report
- Show them in a group of their own
- Goal: one report for all automated tests

## Background
- The Allure report only showed the unit tests, the visual tests had a separate report

## Added Value
- All test results and their trend in one place
- A failed test shows its images in the report

## Stakeholders
- Involved: requester
- Affected: People who read the quality reports

## IT
- allure-playwright (new development dependency)
- Playwright and Allure (already in use)
- GitHub Actions (deploy.yml)

## Critical Success Factors
- Results of both test types are collected before the report is built

## Resources
- Staff: less than one hour
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – one more report configuration
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – the deployment takes about 30 seconds longer

## Required Activities for Implementation
- [x] Collect the results of the visual tests — AI — next step
- [x] Check the report for passed and failed tests — AI — next step
- [x] Update the documentation — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
