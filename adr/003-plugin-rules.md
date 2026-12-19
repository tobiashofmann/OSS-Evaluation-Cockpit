# ADR-003: Rule plugins via config-listed module paths

- Status: accepted
- Date: 2026-11-04

## Context
Users must be able to add rules (definition and implementation) without changing the core.

## Decision
- Every rule, built-in or not, implements the `Rule` interface (`src/core/types.ts`): `id`, `platforms`, optional `precondition`, `run`.
- Rules get repository data only through the `RepoProvider` interface, never through an HTTP client. One rule therefore works for GitHub and GitLab and can be tested without a network.
- User rules are listed in `config.pluginRules` as module paths and loaded with dynamic `import()` (`src/core/plugins.ts`). A module exports a rule as `default` or `rule`, or a list as `rules`. The shape is validated on load.
- Definition and implementation are separate: a rule only runs if `config.rules.<id>` exists, with title, priority and thresholds. Thresholds change without a code change.
- `run` returns a boolean, or `{ result, reason }` if the rule can say why. The reason has a `text`, and built-in rules add a `key` and `params` so the app can translate it. It is stored in the run file.

## Consequences
- Plugins run with the full privileges of the process. Only list code you trust (see also ADR-017).
- Run files are published, so a reason must not contain personal data such as e-mail addresses.
