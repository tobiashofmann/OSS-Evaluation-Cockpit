# Fit the release and documentation rules to the project types

<!-- canvas-meta: branch=feat/rule-project-types; lang=en; phase=final; created=2026-11-27; updated=2026-11-27 -->

![Action Canvas](feat-rule-project-types.png)

## Measure
- Release and documentation rules per type

## Description
- Release rules (rule12, rule32) only for components and tooling
- Documentation rule (rule48) for every project type
- Goal: every rule judges what matters for that type

## Background
- Guidelines rarely publish releases and got warnings for that
- Libraries were never checked for documentation

## Added Value
- No false warnings on releases for guidance projects
- Components without documentation become visible

## Stakeholders
- Involved: project owner (developer)
- Affected: people who read the evaluation results

## IT
- Rule configuration config/config.json, RULES.md, ADR-021

## Critical Success Factors
- Guidance projects stay checked for activity (rule16, rule39)
- The next evaluation applies the new selection

## Resources
- Staff: about an hour
- Costs: no new costs or dependencies

## Implementation
- Time Horizon: 1/5 – Done within hours
- Complexity: 1/5 – Configuration change only
- Cost: 1/5 – No new costs or dependencies
- Risk: 1/5 – Components without docs now get a warning

## Required Activities for Implementation
- [x] Change rule types, tests, RULES.md, ADR-021 — AI — next step
- [x] Review and merge — Project owner — before merging
- [ ] Run the evaluation to refresh the results — Project owner — after merge

## Open Points
- Deferred: priority per project type (needs its own ADR)
