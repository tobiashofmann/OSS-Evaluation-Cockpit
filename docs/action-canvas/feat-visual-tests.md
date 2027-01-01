# Visual regression tests for every page of the app

<!-- canvas-meta: branch=feat/visual-tests; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-visual-tests.png)

## Measure
- Visual regression tests

## Description
- Open every page once and compare one screenshot (17 tests)
- One project page per status: green, blue, yellow, red
- Browser in a Linux container: same result in VS Code, in the terminal and on GitHub
- Goal: find broken pages early and fast

## Background
- Issue #30: The unit tests do not cover the screens, so a broken page was only found by hand

## Added Value
- A broken page stops the deployment
- All pages are checked in about 10 seconds
- A pull request shows how a screen changes
- A report shows the differences of a failed test

## Stakeholders
- Involved: requester
- Affected: People who develop or review the app

## IT
- Playwright (new development dependency)
- Podman or Docker with the Playwright image
- GitHub Actions (ci.yml)

## Critical Success Factors
- Same pixels on Mac and GitHub
- No dependency on dates, real results or network

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 2/5 – container and fixed test data
- Cost: 1/5 – no licenses or infrastructure
- Risk: 2/5 – wanted screen changes need new screenshots

## Required Activities for Implementation
- [x] Write 17 visual tests, also for VS Code — AI — next step
- [x] Compare ARM and Intel Linux — AI — next step
- [x] Break the app on purpose to prove that tests fail — AI — next step
- [x] Update CI, test overview and documentation — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
