# ADR-009: Results are committed to Git, one file per run

- Status: accepted
- Date: 2026-11-04

## Context
The history of results must be available on a static host without a database (ADR-002). A single file per project with all its runs was tried first. Its size limit dropped history, the dashboard had to load every run of every project, and CI and the local server changed the same array, which led to Git conflicts.

## Decision
```
data/index.json                          all projects with their newest run
data/projects/<id>/index.json            ProjectSummary: project fields and runs[] (newest first)
data/projects/<id>/runs/<runId>.json     RunDetail: results[], settings? (ad hoc overrides)
```
- `npm run evaluate` writes these files. The weekly workflow commits them, the local server writes the same files.
- A run summary contains the failed rules. The dashboards need nothing else, so they load only summaries.
- Results are stored without titles and descriptions. These come from `data/rules.json` and the translations.
- History is unlimited unless `retention.maxRunsPerProject` is set.
- The project id is `host__owner__repo`, because the same name can exist on several hosts. The run id starts with the time, so ids sort by date.

## Consequences
- A run adds one file and one summary line: small diffs, and conflicts only in the summary.
- Each run can be traced and deleted on its own.
- `data/` contains many small files. This is fine for Git and GitHub Pages at this scale (about 2 KB per run).
- `data/` is the result history, not a build output. It must never be cleaned up like one.
