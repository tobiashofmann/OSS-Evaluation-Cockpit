# Pin Node 24 and write the result data in one JSON format

<!-- canvas-meta: branch=chore/node-24-json-format; lang=en; phase=final; created=2026-11-27; updated=2026-11-27 -->

![Action Canvas](chore-node-24-json-format.png)

## Measure
- Node 24 and one data format

## Description
- Pin Node 24 for local work and the GitHub workflows
- Server and demo data use the same JSON writer as the command line
- Goal: the same behaviour everywhere, no false changes in data files

## Background
- CI used Node 22, local work Node 24
- Starting the server rewrote variants.json in another format

## Added Value
- Local runs and CI use the same Node version
- Starting the server no longer reformats the data

## Stakeholders
- Involved: project owner (developer)
- Affected: project owner, CI runs

## IT
- Node.js, npm, GitHub Actions (.nvmrc, .github/workflows)
- Local server and sample data script (src/server, scripts)

## Critical Success Factors
- Lint, tests and build pass on Node 24
- Only the timestamp changes when the server rewrites the file

## Resources
- Staff: a few hours
- Costs: no new costs or dependencies

## Implementation
- Time Horizon: 1/5 – Done within hours
- Complexity: 1/5 – Configuration and one changed writer
- Cost: 1/5 – No new costs or dependencies
- Risk: 2/5 – Workflows not yet run on GitHub

## Required Activities for Implementation
- [x] Pin Node 24, shared JSON writer, test, README — AI — before merging
- [x] Review and merge — Project owner — before merging
- [ ] Check the workflows on GitHub — Project owner — after merge

## Open Points
