# One result file per evaluation run, with project summaries and usability improvements

<!-- canvas-meta: branch=feat/run-files; lang=en; phase=final; created=2026-11-26; updated=2026-11-26 -->

![Action Canvas](feat-run-files.png)

## Measure
- One file per evaluation run

## Description
- Store each evaluation run in its own file, plus one summary per project
- Delete single runs, optional retention limit, migration of old data
- Show API request estimates, "Test All", project tabs, chart fixes
- Sortable project table and progress per check
- Goal: complete result history with a fast and convenient dashboard

## Background
- The single result file per project dropped history after 100 runs
- The dashboard loaded every run of every project
- CI and local server changed the same list, causing Git conflicts
- Single runs were hard to delete

## Added Value
- Result history is no longer limited
- Dashboards load only small project summaries
- New runs give small changes and fewer Git conflicts
- Single runs can be deleted cleanly
- Evaluations are easier to start, follow and plan (API requests)

## Stakeholders
- Involved: project owner (developer)
- Affected: project owner

## IT
- TypeScript, Vue 3, UI5 Web Components (package.json, vite.config.ts)
- JSON result files in Git, no database (data/, ADR-011)
- Local Express server and evaluation CLI (src/server, src/cli)
- GitHub API via Octokit, GitLab via HTTP (src/providers)
- GitHub Actions and GitHub Pages (.github/workflows)

## Critical Success Factors
- Old result files stay readable and migrate without loss
- Lint and tests pass, test coverage at least 70%
- New texts exist in English, German and Brazilian Portuguese
- Basic accessibility, also for sortable table headers

## Resources
- Staff: 1–2 person-days with AI assistance
- Costs: no new licenses or infrastructure
- Data: committed result files in data/
- Access: GitHub and GitLab tokens for evaluation runs

## Implementation
- Time Horizon: 2/5 – Development is done; only deployment remains
- Complexity: 3/5 – New data layout touches CLI, server and UI
- Cost: 1/5 – No new dependencies or paid services
- Risk: 2/5 – Data format changes; tests, lint and build now pass

## Required Activities for Implementation
- [x] Run files, migration, UI, ADR-011 — AI — before merging
- [x] API estimates, Test All, tabs, charts — AI — before merging
- [x] Fix 3 failing tests, update rule13 spec — AI — before merging
- [x] Sorting, progress: committed, tests doc — AI — before merging
- [x] Review and merge into master — Project owner — before merging
- [ ] Deploy to GitHub Pages — Project owner — after merge

## Open Points
- Follow-up: add one further reason to the background
- Follow-up: align RULES.md with config.json (rules 6–8, 18, 33, 36, 37)
