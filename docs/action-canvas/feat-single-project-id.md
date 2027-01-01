# Build the project id in one place only

<!-- canvas-meta: branch=feat/single-project-id; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-single-project-id.png)

## Measure
- One place for the project id

## Description
- Editing a project uses the shared function for the project id
- Goal: the format of the id is defined once

## Background
- Issue #20: the route for editing projects had its own copy of the format

## Added Value
- A later change of the format cannot be forgotten in one place

## Stakeholders
- Involved: requester
- Affected: developers; nothing changes for users

## IT
- Local server (Express): src/server/app.ts
- Shared function: projectId in src/core/results.ts

## Critical Success Factors
- The behaviour stays the same

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – one line
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – no change in behaviour

## Required Activities for Implementation
- [x] Use the shared function — AI — next step
- [x] Write a test for editing projects in sub groups — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
