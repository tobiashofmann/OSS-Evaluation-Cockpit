# Add the ABAP Processing Center (abap-prc) to the evaluated projects

<!-- canvas-meta: branch=feat/add-abap-prc; lang=en; phase=plan; created=2026-12-24; updated=2026-12-24 -->

![Action Canvas](feat-add-abap-prc.png)

## Measure
- Add abap-prc to the evaluated projects

## Description
- Add `brandeis-consulting/abap-prc` to `config/repos.json`, type `component`, tag `abap`
- `abap-prc-tools` stays `tooling`: helpers for setup and clean-up, not called by abap-prc
- Goal: abap-prc is evaluated with the same rules as the other projects

## Background
- (Assumption) Only the helper repository abap-prc-tools is evaluated so far, the framework itself is missing

## Added Value
- (Assumption) The rating covers the framework that is delivered, not only its helpers

## Stakeholders
- Involved: requester
- Affected: (Assumption) users of the cockpit who look for ABAP projects

## IT
- Project list `config/repos.json`
- GitHub repository `brandeis-consulting/abap-prc`

## Critical Success Factors
- The project type fits, because it decides which rules apply

## Resources
- Staff: less than one person-day
- Access: GitHub token for the evaluation

## Implementation
- Time Horizon: 1/5 – one entry in the project list
- Complexity: 1/5 – configuration only, no code change
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – other projects are not affected

## Required Activities for Implementation
- [x] Add the entry to the project list — AI — next step
- [x] Run lint and unit tests — AI — next step
- [ ] Evaluate abap-prc and commit the results — _open_ — _open_
- [ ] Confirm the assumptions — requester — before merging

## Open Points
- Why is abap-prc added now?
- Evaluate abap-prc on this branch, or after the merge?
