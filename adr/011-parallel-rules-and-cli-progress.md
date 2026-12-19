# ADR-011: Rules run in parallel, progress view of the CLI

- Status: accepted
- Date: 2026-11-26

## Context
`npm run evaluate` printed little more than one line per project, so users could not see what was happening. Rules ran one after the other, and most of the time is spent waiting for API answers.

## Decision
- Up to 4 rules of a project run at the same time (`--parallel` changes it). Projects are still evaluated one after the other, so there is one live view. The same default applies to the CI run and the local server.
- Results keep the order of the rule registry, independent of the order in which rules finish.
- The engine and `runEvaluation` report state changes as events; the view lives only in `src/cli/reporter.ts`.
- The view uses a few ANSI sequences and no dependency. Without a terminal it writes a plain log.

## Consequences
- Runs are faster, but requests arrive in bursts. GitHub may answer with a secondary rate limit; the throttling plugin waits and retries. `--parallel 1` restores the old behaviour.
- Rules, including plugin rules, must not depend on another rule having finished. Providers share cached requests as promises.
- The progress counter of the local server counts finished rules and can lag by the number of running rules.
