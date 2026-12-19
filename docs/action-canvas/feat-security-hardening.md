# Fix the findings of the security review: write token, rule ids, origin check

<!-- canvas-meta: branch=feat/security-hardening; lang=en; phase=final; created=2026-11-27; updated=2026-11-27 -->

![Action Canvas](feat-security-hardening.png)

## Measure
- Security review fixes

## Description
- Evaluation runs without write access; a separate job commits the results
- Only real rule ids pass the validation (no "constructor", "__proto__")
- The local server answers "Origin: null" with 403 instead of 500
- Goal: evaluation code cannot push to the repository

## Background
- The evaluation ran all npm code with a token that can push and deploy
- Inherited object names were accepted as rule ids in variants
- A request from a sandboxed page caused a server error and a stack trace

## Added Value
- Code run by the evaluation can no longer push to the repository
- Variant files contain only real rule ids
- Clear 403 answer instead of a server error

## Stakeholders
- Involved: project owner (developer)
- Affected: people who run the weekly evaluation or the local server

## IT
- GitHub Actions workflow evaluate.yml (artifact between two jobs, ADR-020)
- Validation in src/core/validate.ts, local server src/server/app.ts

## Critical Success Factors
- The weekly evaluation still commits and publishes results
- Only JSON and Markdown files under data/ are committed

## Resources
- Staff: half a day
- Costs: no new costs or dependencies

## Implementation
- Time Horizon: 1/5 – Done within hours
- Complexity: 2/5 – Workflow split plus two small code fixes
- Cost: 1/5 – No new costs or dependencies
- Risk: 2/5 – The workflow change can only be fully tested on GitHub

## Required Activities for Implementation
- [x] Split evaluate.yml, workflow tests, ADR — AI — next step
- [x] Own-key check for rule ids, tests — AI — next step
- [x] 403 for an unreadable Origin, test — AI — next step
- [x] Review and merge — Project owner — before merging
- [ ] Run the evaluation workflow once on GitHub — Project owner — after merge

## Open Points
- Deferred: pin actions to commit SHAs, limit the response size of API calls
- Known limit: evaluation still holds the read tokens; deploy still runs npm build
