# Clean script that removes all generated artifacts of the repository

<!-- canvas-meta: branch=feat/clean-script; lang=en; phase=final; created=2026-11-29; updated=2026-11-29 -->

![Action Canvas](feat-clean-script.png)

## Measure
- Clean script for generated artifacts

## Description
- New command npm run clean
- Goal: all generated artifacts are removed in one step

## Background
- Removing output folders by hand is tedious and error-prone
- Leftover output should not distort a new build or test run
- Generated files and caches take up disk space

## Added Value
- One command instead of deleting five folders by hand
- Builds and tests can start from a clean state
- Results, tokens and installed packages are protected

## Stakeholders
- Involved: Tobias Hofmann (maintainer)
- Affected: maintainer and contributors

## IT
- Node 24 and npm scripts (package.json)
- TypeScript run with tsx (scripts/clean.ts)

## Critical Success Factors
- Never deletes data/, .env or node_modules
- New output folders are added to the list in src/cli/clean.ts

## Resources
- Staff: under 1 person-day
- No licenses, infrastructure or new packages

## Implementation
- Time Horizon: 1/5 – a few hours
- Complexity: 1/5 – a fixed list of folders is removed
- Cost: 1/5 – no new packages or infrastructure
- Risk: 2/5 – deletes files; fixed list, covered by tests

## Required Activities for Implementation
- [x] Script, unit tests and documentation — AI — next step
- [x] Lint, tests and a real run of the script — AI — before merging
- [x] Review, commit and merge approval — Tobias Hofmann — before merging

## Open Points
