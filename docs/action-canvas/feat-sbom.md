# Software bill of materials (SBOM) for the released product and the development process

<!-- canvas-meta: branch=feat/sbom; lang=en; phase=final; created=2026-11-26; updated=2026-11-26 -->

![Action Canvas](feat-sbom.png)

## Measure
- SBOM for production and development

## Description
- Script for an SBOM of the released product and one for development
- Both as CycloneDX and SPDX, uploaded by the CI workflow
- Goal: know which components are used

## Background
- Supply chain transparency: react quickly to vulnerable components

## Added Value
- Affected components can be looked up when a vulnerability is reported
- Production and development components are separated
- Licenses of the components are listed

## Stakeholders
- Involved: project owner (developer)
- Affected: project owner

## IT
- npm sbom and package-lock.json (package.json)
- TypeScript script (scripts/sbom.ts, src/cli/sbom.ts)
- GitHub Actions artifact upload (.github/workflows/ci.yml)

## Critical Success Factors
- Production SBOM is complete
- Works with the npm version used in CI
- No SBOM is written if packages are missing

## Resources
- Staff: a few hours
- Costs: no new dependencies
- Access: installed packages (npm ci)

## Implementation
- Time Horizon: 1/5 – Done within hours
- Complexity: 2/5 – Own filtering, npm omit option is unreliable
- Cost: 1/5 – No new costs or dependencies
- Risk: 2/5 – Checked with npm 10 and 12; GitHub run not yet seen

## Required Activities for Implementation
- [x] SBOM script, npm scripts and tests — AI — before merging
- [x] CI upload, README, ADR-012 — AI — before merging
- [x] Review and merge into main — Project owner — before merging
- [ ] Check SBOM upload in GitHub Actions — Project owner — after merge

## Open Points
