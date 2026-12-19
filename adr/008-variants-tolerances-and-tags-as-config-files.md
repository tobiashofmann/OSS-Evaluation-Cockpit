# ADR-008: Variants, tolerances and tags are configuration files

- Status: accepted
- Date: 2026-11-04

## Context
Teams judge projects differently: they need their own selection of checks, their own thresholds and their own strictness. They also want to see the projects of a product or a department together. All of this must work in CI and on the static site, without a database (ADR-002).

## Decision
- **Variants:** `config/variants/<id>.json` holds only the differences to `config.json` (rules switched on or off, thresholds), the tolerances and the linked projects. The built-in variant is `config.json` itself.
- **Status:** the worst failure decides: mandatory = red, optional = yellow, informative = blue, otherwise green.
- **Tolerances:** `optionalTolerance` and `infoTolerance` say how many optional and informative checks may fail without changing the status. Without them almost no real project would be green, and the status would not separate good projects from weak ones. A mandatory failure is never tolerated. The built-in variant takes its values from `scoring` in `config.json`.
- **A run is self-contained:** it stores its variant and its tolerances, and an ad hoc run also its settings. Later changes to the configuration do not change the meaning of old results.
- **Tags:** an optional list per project in `config/repos.json`. There is no separate tag file: a tag exists while a project carries it, so nothing can get out of step. The overall status of a tag is the worst status of its tested projects, the same principle as within a project.
- **Read-only site:** `data/variants.json` and `data/index.json` contain a copy of what the app needs, because only `data/` is published.

## Consequences
- Variants and tags are reviewed and versioned like code.
- Changes made by hand in `config/` reach the site with the next evaluation, which rebuilds the copies.
- The overall status of a tag is strict: one failed project makes it red.
