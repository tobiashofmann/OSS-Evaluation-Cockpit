# ADR-013: The project type decides which rules apply

- Status: accepted
- Date: 2026-11-26

## Context
Projects are used in different ways. The license of a library matters, because the library becomes part of the product. The license of a linter usually does not. A guideline has no releases to check. With one set of rules for all, projects fail for reasons that say nothing about them.

## Decision
Every project in `repos.json` has a required `type`. It answers one question: does code of the project end up in what we deliver?

| Type | Answer |
| --- | --- |
| `component` | Yes, it becomes part of the product. |
| `tooling` | No, but it is used to develop, build or run the product. |
| `guidance` | Neither, it gives rules or direction. |

- A rule may list `projectTypes` in `config.json`. Without the list it applies to every type. Which rules are limited is configuration, not architecture.
- The rule engine checks the type, like the platform. A rule that does not apply is skipped: no result, no effect on the status.
- The type never changes the priority of a rule. Otherwise the same failure would mean different things in different projects. A team that needs another strictness uses a variant (ADR-008).

## Consequences
- The type depends on how we use a project, not only on the project: a runtime that is delivered with the product is a `component`.
- Security rules also apply to `tooling`, because a compromised tool endangers the supply chain as well.
- A new type needs a change in `src/core/projectTypes.ts`, both schemas and the UI texts.
