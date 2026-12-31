# Issue template for reporting a bug

<!-- canvas-meta: branch=feat/issue-template-bug-report; lang=en; phase=ongoing; created=2026-12-31; updated=2026-12-31 -->

![Action Canvas](feat-issue-template-bug-report.png)

## Measure
- Issue template: report a bug

## Description
- Form that asks where the bug happens, what happens, what was expected and how to reproduce it
- Environment and error messages are optional
- Goal: a bug can be reproduced from the report

## Background
- Issue #11: there are no templates for the different kinds of issues

## Added Value
- Fewer questions before a bug can be fixed
- Security vulnerabilities are sent to the private channel

## Stakeholders
- Involved: requester
- Affected: people who report bugs, maintainers who fix them

## IT
- GitHub issue forms: .github/ISSUE_TEMPLATE/bug-report.yml
- GitHub Security Advisories (link from SECURITY.md)

## Critical Success Factors
- No confidential data in public issues: the form warns about tokens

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
