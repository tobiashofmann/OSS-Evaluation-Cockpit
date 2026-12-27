# Protect the main branch and let only the evaluation commit its results directly

<!-- canvas-meta: branch=feat/protect-main; lang=en; phase=plan; created=2026-12-27; updated=2026-12-27 -->

![Action Canvas](feat-protect-main.png)

## Measure
- Protect the main branch

## Description
- Changes to main need a pull request; force pushes and deletion are blocked
- The evaluation commits its results with its own deploy key
- Goal: main is only changed by merges, and the dashboard still updates by itself

## Background
- main could be changed directly, without a pull request
- Protection alone would stop the evaluation from saving its results

## Added Value
- No accidental direct change, force push or deletion of main
- Evaluation results still appear without manual work

## Stakeholders
- Involved: requester
- Affected: everyone who contributes to the repository

## IT
- GitHub ruleset, deploy key, environment `evaluation-commit` with secret `EVAL_DEPLOY_KEY`
- Workflow `.github/workflows/evaluate.yml`

## Critical Success Factors
- The evaluation can still push to the protected main
- The site is published once per evaluation

## Resources
- Staff: less than one person-day
- Access: administrator rights on the GitHub repository

## Implementation
- Time Horizon: 1/5 – one workflow change and one repository setting
- Complexity: 2/5 – push rights and deployment depend on each other
- Cost: 1/5 – no licenses or infrastructure
- Risk: 2/5 – a wrong setting stops the result commits

## Required Activities for Implementation
- [x] Create the deploy key and store it as a secret — AI — next step
- [x] Limit the key to workflows on main — AI — next step
- [x] Change the workflow, tests and documentation — AI — next step
- [ ] Merge the pull request — requester — next step
- [ ] Turn on the protection of main — AI — after merge
- [ ] Run an evaluation as a check — AI — after merge
