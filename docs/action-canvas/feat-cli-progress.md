# Verbose progress view for the command line evaluation

<!-- canvas-meta: branch=feat/cli-progress; lang=en; phase=final; created=2026-11-26; updated=2026-11-26 -->

![Action Canvas](feat-cli-progress.png)

## Measure
- Verbose CLI progress

## Description
- Show the current project and its rules grouped by state
- Finished projects show only the sum
- Counters completed/running/total, aligned summaries, parallel rules
- Goal: users see what is happening at a glance

## Background
- The output of npm run evaluate was very sparse
- Users could not see what is happening

## Added Value
- Running, failed and waiting rules are visible at any time
- Reasons for rules that fail to run are shown
- Faster runs through parallel rules

## Stakeholders
- Involved: project owner (developer)
- Affected: users of npm run evaluate, CI run

## IT
- TypeScript CLI (src/cli) and rule engine (src/core)
- GitHub and GitLab APIs, now called in parallel
- GitHub Actions evaluation run (.github/workflows/evaluate.yml)

## Critical Success Factors
- Easy to read in a terminal and in CI logs
- Parallel calls stay within API rate limits
- Evaluation results stay the same

## Resources
- Staff: a few hours
- Costs: no new costs or dependencies
- Access: API tokens for a real run

## Implementation
- Time Horizon: 1/5 – Done within hours
- Complexity: 3/5 – Parallel rules and redrawing the terminal
- Cost: 1/5 – No new costs or dependencies
- Risk: 2/5 – Real run of 17 projects worked; rate limits remain

## Required Activities for Implementation
- [x] Parallel rules and progress events — AI — before merging
- [x] Progress view, options, tests, docs — AI — before merging
- [x] Try with real tokens — Project owner — before merging
- [x] Review and merge into main — Project owner — before merging

## Open Points
