# Allow MPL-2.0, EPL-2.0 and OSC-1.0 in the license rule

<!-- canvas-meta: branch=feat/more-licenses; lang=en; phase=final; created=2026-12-20; updated=2026-12-20 -->

![Action Canvas](feat-more-licenses.png)

## Measure
- Allow three more licenses

## Description
- Projects under MPL-2.0, EPL-2.0 or OSC-1.0 pass the license rule
- Goal: projects under these OSI-approved licenses no longer fail

## Background
- More licenses are enterprise friendly than MIT, Apache-2.0 and ISC
- Companies, or the open source software they use, rely on them
- The rule is mandatory, so one failure marks the whole project as failed

## Added Value
- Projects under enterprise-friendly licenses get a fair result

## Stakeholders
- Involved: project owner (developer)
- Affected: everyone reading the results, and the evaluated projects

## IT
- Rule settings: config/config.json, RULES.md
- GitHub and GitLab API: license of the project, read only

## Critical Success Factors
- GitHub does not recognize OSC-1.0: such projects pass only if package.json states it
- Stored results change only with the next evaluation

## Resources
- Staff: under one hour (AI)
- Costs: none

## Implementation
- Time Horizon: 1/5 – less than one hour
- Complexity: 1/5 – three more entries in a list
- Cost: 1/5 – no new costs or dependencies
- Risk: 1/5 – existing licenses are judged as before

## Required Activities for Implementation
- [x] Extend rule settings and RULES.md — AI — next step
- [x] Update tests and test table — AI — before merging
- [x] Merge to main — project owner — before go-live

## Open Points
