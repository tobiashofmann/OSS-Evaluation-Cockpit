# JUnit test report of the unit tests for CI tools

<!-- canvas-meta: branch=feat/test-report; lang=en; phase=final; created=2026-11-26; updated=2026-11-26 -->

![Action Canvas](feat-test-report.png)

## Measure
- JUnit test report

## Description
- Write the results of the unit tests to reports/junit.xml
- Upload the report in the CI workflow, also when tests fail
- Goal: CI and other tools can read the test results

## Background
- Test results were only visible as console output
- Tools need a standard file format to process them

## Added Value
- Test results are available in a widely supported format
- Failed tests can be examined from the CI run artifact
- Console output stays as before

## Stakeholders
- Involved: project owner (developer)
- Affected: project owner

## IT
- Vitest with built-in JUnit reporter (vitest.config.ts)
- GitHub Actions artifact upload (.github/workflows/ci.yml)

## Critical Success Factors
- Report is written by npm run test and npm run test:coverage
- Console output and GitHub annotations are kept

## Resources
- Staff: a few hours
- Costs: no new costs or dependencies
- Access: none beyond the repository

## Implementation
- Time Horizon: 1/5 – Development is done within hours
- Complexity: 1/5 – Configuration change only
- Cost: 1/5 – No new costs or dependencies
- Risk: 1/5 – Upload step is not yet verified on GitHub

## Required Activities for Implementation
- [x] Configure JUnit report, ignore reports/ — AI — before merging
- [x] CI upload step and README — AI — before merging
- [x] Review and merge into master — Project owner — before merging
- [ ] Check report upload in GitHub Actions — Project owner — after merge

## Open Points
