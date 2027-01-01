# Serve only files inside data in the development server

<!-- canvas-meta: branch=feat/dev-server-data-folder; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-dev-server-data-folder.png)

## Measure
- Correct data folder in development

## Description
- Only files inside data/ are served as result files
- Asking for the folder itself no longer causes an error
- Goal: the development server behaves predictably

## Background
- Issue #38: the folder check was incomplete, and /data/ caused a server error

## Added Value
- The folder check is correct and covered by a test

## Stakeholders
- Involved: requester
- Affected: developers who use npm run dev

## IT
- Development server (Vite): vite.config.ts
- File functions: src/cli/files.ts

## Critical Success Factors
- Result files and notes still load in development

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – one small function
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – development server only

## Required Activities for Implementation
- [x] Move the check into a tested function — AI — next step
- [x] Check the running development server — AI — next step
- [x] Write a test for the folder check — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
