# Issue template for requesting a flavor (exception) for one project

<!-- canvas-meta: branch=feat/issue-template-flavor; lang=en; phase=ongoing; created=2026-12-31; updated=2026-12-31 -->

![Action Canvas](feat-issue-template-flavor.png)

## Measure
- Issue template: project flavor

## Description
- Form that asks for the project, the checks to change and the reason
- The reason must be unique to the project; the form shows a sufficient and an insufficient one
- Goal: exceptions are only granted for a good reason

## Background
- Issue #11: there are no templates for the different kinds of issues
- Exceptions without a real reason would make results incomparable

## Added Value
- Requests can be decided without questions
- The reason for each exception is documented

## Stakeholders
- Involved: requester
- Affected: people who request exceptions, maintainers who decide on them

## IT
- GitHub issue forms: .github/ISSUE_TEMPLATE/project-flavor.yml

## Critical Success Factors
- The form makes clear which reasons are sufficient
- The maintainer still judges the reason; the form cannot

## Resources
- Staff: less than one person-day
- Costs: none

## Implementation
- Time Horizon: 1/5 – one form
- Complexity: 1/5 – one configuration file
- Cost: 1/5 – no licenses or infrastructure
- Risk: 1/5 – no change to the app; the form can be edited at any time

## Required Activities for Implementation
- [x] Write the form — AI — next step
- [x] Check the form against the GitHub format — AI — before merging
- [ ] Review the form — requester — before pushing
- [ ] Push the branch — AI — after the review
- [ ] Merge the pull request — requester — after the review
