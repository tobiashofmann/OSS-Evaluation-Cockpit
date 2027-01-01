# Save long project notes in every language

<!-- canvas-meta: branch=feat/long-notes; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-long-notes.png)

## Measure
- Long notes in every language

## Description
- The size limit for saving notes fits the allowed 100,000 characters in every language
- Goal: a note of the allowed length can always be saved

## Background
- Issue #18: long notes could not be saved if their characters need several bytes, for example in Chinese

## Added Value
- Notes have the same maximum length in every language

## Stakeholders
- Involved: requester
- Affected: people who write long project notes

## IT
- Local server (Express): src/server/app.ts, src/server/notes.ts

## Critical Success Factors
- All other requests keep the smaller limit

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – one additional limit
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – only affects saving notes

## Required Activities for Implementation
- [x] Raise the size limit for notes — AI — next step
- [x] Write tests that fail without the fix — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
