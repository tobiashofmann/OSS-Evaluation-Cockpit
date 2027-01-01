# Screenshots of passed visual tests in the Allure report

<!-- canvas-meta: branch=feat/visual-report-screenshots; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-visual-report-screenshots.png)

## Measure
- Screenshots in the Allure report

## Description
- Add the screenshot of the page to every passed visual test
- Rename the unit tests of the visual test setup
- Goal: the report shows what was tested

## Background
- Issue #57: Passed visual tests had no image, and the unit tests of their setup looked like the visual tests

## Added Value
- The website shows how every page of the app looks
- The two kinds of tests are easy to tell apart

## Stakeholders
- Involved: requester
- Affected: People who read the quality reports

## IT
- Playwright and Allure (already in use)

## Critical Success Factors
- The image in the report is the one the test has compared

## Resources
- Staff: less than one hour
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – a few lines of code
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – the report grows by about 2 MB

## Required Activities for Implementation
- [x] Add the screenshots to the report — AI — next step
- [x] Rename the unit tests — AI — next step
- [x] Update the documentation — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
