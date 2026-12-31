# Issue template for adding a project to the evaluation

<!-- canvas-meta: branch=feat/issue-template-add-project; lang=en; phase=ongoing; created=2026-12-31; updated=2026-12-31 -->

![Action Canvas](feat-issue-template-add-project.png)

## Measure
- Issue template: add a project

## Description
- Form that asks for all values a new project needs: name, type, platform, owner, repository
- Tags, npm package, base URL and description are optional
- Goal: a request can be added to config/repos.json without questions

## Background
- Issue #11: there are no templates for the different kinds of issues
- A project can only be added if its required values are known

## Added Value
- Complete requests, fewer questions
- People without write access can suggest projects

## Stakeholders
- Involved: requester
- Affected: people who suggest projects, maintainers who add them

## IT
- GitHub issue forms: .github/ISSUE_TEMPLATE/add-project.yml
- config/repos.schema.json as the source of the required values

## Critical Success Factors
- The form and the schema stay in step (checked by a test)
- Each value is explained in plain words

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
- [x] Test against the schema, test table — AI — before merging
- [ ] Review the form — requester — before pushing
- [ ] Push the branch — AI — after the review
- [ ] Merge the pull request — requester — after the review
