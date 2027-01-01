# Save changes completely or not at all when a result file is damaged

<!-- canvas-meta: branch=feat/atomic-project-changes; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-atomic-project-changes.png)

## Measure
- No half-saved changes

## Description
- Before a change is saved, the server checks the result files of all projects
- If one is damaged, nothing is changed and the message names the file
- Goal: a reported error means that nothing was saved

## Background
- Issue #16: changes were saved although the server reported an error
- Trying again then failed, because the project was already in the list

## Added Value
- Error messages can be trusted
- No manual repair of repos.json after an error

## Stakeholders
- Involved: requester
- Affected: people who manage projects with the local server

## IT
- Local server (Express): src/server/app.ts
- Result files: data/projects

## Critical Success Factors
- A project with a damaged file can still be deleted
- If several files are damaged, they must be repaired by hand, for example from Git

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – one check used by several routes
- Cost: 1/5 – no licenses or infrastructure
- Risk: 2/5 – a damaged file now blocks changes to other projects

## Required Activities for Implementation
- [x] Check the result files before each change — AI — next step
- [x] Write tests that fail without the fix — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
