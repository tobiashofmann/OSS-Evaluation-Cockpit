# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Project for evaluating open source projects against a configurable test suite (SAP Fiori Horizon look).

Before building or changing any screen, read docs/UI-DESIGN.md and follow it.

## General

- Store design and architectural decisions in folder docs
- Do not store everything there, only the important decisions that are needed to understand the WHY of the app
- Store architectural decisions records in folder adr
- An ADR explains WHY the architecture is the way it is (stack, storage, security, interfaces). It is not a log: changes to single rules, thresholds, screens or features get no ADR. The reason for a rule setting belongs in RULES.md. If a decision changes, update its ADR instead of adding one that amends it

## Architecture

- The project uses TypeScript
- Vue and UI5 WebComponents for the UI
- Theme: Fiori Horizon
- Support for Dark Mode: manually and use system or user preferences
- Support i18n. At least English, German and Brazilian Portuguese
- Support basic a11y
- A database should be avoided. A target runtime is GitHub pages.
- Data is stored in JSON files
- Configuration is in JSON or YAML files
- The frontend follows the design system tokens
- Rules are read from JSON file
- The provided rules - definition and implementation - can be extended by users. That is, the rules' architecture allows plugging in new rules
- The rules that the project must implement are defined in RULES.md
- the rules must be executable in a GitHub CI pipeline

## Code

- Each feature lives in its own feature branch: feat/<feat-name>
- do not create PR / MR before asking and getting an OK from the user
- Use TypeScript
- Use Strict Mode
- License: Apache 2.0 (`LICENSE`). Every new code file (`.ts`, `.js`, `.vue`, `.css`, `.html`, `.yml`, `.yaml`) starts with two comment lines in this order: `Copyright <year of creation> Tobias Hofmann` (the year the file was created) and `SPDX-License-Identifier: Apache-2.0`. In HTML, they follow `<!doctype html>`; in scripts, they follow the shebang. Do not add them to installed skills (`.agents/`, `.claude/`).
- Document all methods using JSDoc / TSDoc
- run npm lint before committing code to git
- Code needs unit tests.
- Test coverage should be at least 70% overall
- Capture unit tests in a MD table: what is tested from a functional side, which tests do this (file, methods) and also list if these tests are implemented. This means: the test table can contain tests that are not yet tested, e.g. because they are UI tests
- UI tests: only the visual tests in `tests/visual` (ADR-019): one screenshot per page, for failing fast. Do not add detailed UI tests unless asked.

## Commands

- `npm run dev` / `npm run build` / `npm run preview`: Vite dev server, production build (type-checks first), preview.
- `npm run docs:dev` / `docs:build`: the website (VitePress, config in `docs/.vitepress`). `npm run reports`: Allure (unit and visual tests, needs Podman or Docker), coverage and SBOM reports. `npm run site`: the whole Pages site in `_site/` (ADR-018).
- `npm run clean`: removes the generated artifacts listed in `src/cli/clean.ts`; add new output folders there. Never `data/`.
- `npm run lint`: ESLint plus `vue-tsc --noEmit`. Run before every commit.
- `npm test`: Vitest. Single file: `npx vitest run tests/<name>.test.ts`; single test: add `-t "<name>"`. `npm run test:coverage` enforces 70%.
- `npm run test:visual`: compares one screenshot per page; builds the app first if the source is newer. Only the browser runs in a container (`src/cli/visualTests.ts`, needs Podman or Docker, ADR-019), so the tests also run from VS Code. `npm run test:visual:report` opens the report with the differences. After a wanted change of a screen: `npm run test:visual:update`, then look at the changed images in `tests/visual/screenshots`. Test data: `tests/visual/fixture.ts`, never `config/` or `data/`.
- `npm start` (build, then server; options after `--`) / `npm run serve` (after `npm run build`) / `npm run dev:server`: local server flavor with write API (ADR-007). The static build/`npm run preview` is the read-only flavor; the UI detects the flavor via `GET api/capabilities`.
- `npm run evaluate` (options `-- --variant default|all|<id>`, `-- --only <ids>`): runs all rules for `config/repos.json` and writes `data/` (needs env `token` / `gitlab_token`). `npm run sample-data` writes demo data without tokens (refuses to overwrite real results unless `-- --force`). Tokens: env var `token`/`gitlab_token` (or `.env`), else the macOS Keychain (`npm run token -- set github`, `src/cli/keychain.ts`, ADR-006). A token is only sent to its own host: other hosts than github.com/gitlab.com need `token__<host>` / `gitlab_token__<host>` (`src/core/tokens.ts`, ADR-014).

## Structure

- `src/core`, `src/rules`, `src/providers`, `src/cli`: framework-free logic, shared by the UI build and the CI runner. Rules only use the `RepoProvider` interface (`src/providers/types.ts`), never an HTTP client. GitHub access goes through Octokit (`src/providers/octokit.ts`, ADR-005); GitLab uses `HttpClient`. Token setup for humans: `docs/GITHUB-TOKEN.md`.
- `src/server`: Express local server (write API for projects, variants, evaluation jobs). Loopback only; only github.com/gitlab.com can be added through the API (token safety).
- `src/ui`: Vue 3 app with UI5 Web Components (`ui5-*` tags are registered as custom elements in `vite.config.ts`). It only reads `data/*.json`; scoring lives in `src/core`.
- `config/`: `config.json` (rules, thresholds, optional `pluginRules` module paths) and `repos.json`, with JSON schemas extracted from RULES.md. A rule needs a matching entry in `config.rules`.
- Tags (ADR-008): optional `tags` per entry in `config/repos.json`, copied to `data/index.json` by `rebuildIndex`; roll-up in `src/core/tags.ts`. No separate tag file.
- `config/variants/`: variant files (ADR-008). Project ids are `host__owner__repo`. UI follows the mocks in `design/` (read `design/MOCK.md`; screenshots are embedded in `design/screen-mocks.html`).
- `data/`: committed result files, one summary per project (`projects/<id>/index.json`) and one file per run (`projects/<id>/runs/<runId>.json`, ADR-009); results are stored slim, titles come from `rules.json`. Old single-file results are converted by `npm run migrate-data`. Committed result files written by `npm run evaluate` (history, newest first). `data/index.json` with `sample: true` is demo data.
- Website (ADR-018): `docs/index.md`, `quickstart.md`, `quality-reports.md`, each also in `docs/de/` and `docs/pt-BR/`. Keep all three in step. New ADRs appear in the sidebar by themselves.
- Decisions: `adr/`. Test overview: `docs/test-table.md` (update it with every test change): add a row to the section of its area, not at the end; keep the matrix at the top in step; a test that is not automated gets "No" and its steps (Given/When/Then) in the same section; assumptions that apply to all tests go to the top. UI rules: `docs/UI-DESIGN.md`.
- Adding a built-in rule: `src/rules/ruleN.ts`, register it in `src/rules/index.ts`, add the config entry and schema in `config/`, add UI texts to `src/ui/i18n/ruleTexts.*.ts`, add tests.
- UI texts live in `src/ui/i18n/{en,de,pt-BR}.ts`; a test enforces identical keys and placeholders.

## RULES.md

`RULES.md` (German) is the specification for the target rule catalog (GitHub and GitLab, `config.json`/`repos.json` JSON schemas, rule priorities). It describes the intended behaviour only. It is not a description of the implementation (the rules are implemented in `src/rules`), and it is large (~75 KB), so read only the sections you need (`grep -n "^## " RULES.md`).
