# Count the issues of large GitLab projects correctly

<!-- canvas-meta: branch=feat/gitlab-issue-statistics; lang=en; phase=final; created=2027-01-01; updated=2027-01-01 -->

![Action Canvas](feat-gitlab-issue-statistics.png)

## Measure
- Correct issue numbers for GitLab

## Description
- Issues are counted with the statistics function of GitLab instead of reading the list
- Goal: correct results for projects of any size

## Background
- Issue #37: above 10,000 issues the numbers were cut off and a check could pass by mistake

## Added Value
- Correct results for rule3, rule26 and rule37
- One or two requests per check instead of up to 200

## Stakeholders
- Involved: requester
- Affected: people who evaluate projects on GitLab

## IT
- GitLab connection: src/providers/gitlab.ts
- External service: GitLab API (issues_statistics)

## Critical Success Factors
- Same numbers as before for smaller projects
- A missing answer is never counted as zero issues

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – hours
- Complexity: 1/5 – one function replaced by a simpler one
- Cost: 1/5 – no licenses or infrastructure
- Risk: 2/5 – GitLab can time out for very large projects (rule26)

## Required Activities for Implementation
- [x] Use the statistics function for all issue numbers — AI — next step
- [x] Compare the numbers with real GitLab projects — AI — next step
- [x] Update the specification in RULES.md — AI — next step
- [x] Write tests that fail without the fix — AI — next step
- [x] Run lint, all tests and the build — AI — before merging
- [ ] Review and merge the pull request — requester — before merging
