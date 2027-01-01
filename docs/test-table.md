# Unit test table

Functional coverage of the unit tests. Rows with "No" are planned or not unit-testable yet (for example UI behavior; no UI tests are implemented).

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Status ordering | tests/status.test.ts | `STATUS_ORDER`: green, blue, yellow, red, `none` last | Yes |
| Next steps of a yellow or red run: tasks for blue and green, tolerances of the run, grouped by complexity with the easiest first, none for other statuses | tests/improvement.test.ts | `improvementPlan` | Yes |
| Every rule has a complexity and a task text in three languages; plugin rules show their title | tests/i18n.test.ts | `locales`, `ruleTask` | Yes |
| Complexity table in RULES.md matches config.json | tests/validate.test.ts | `reference config` | Yes |
| Next Steps button and dialog on the project page | - | UI, no UI tests by decision | No |
| Buffer of a green or blue status: failures left per type, checked against `computeStatus`, tight at 0, none for other statuses | tests/status.test.ts | `statusBuffer` | Yes |
| Buffer line on the project page and in the projects table | - | UI, no UI tests by decision | No |
| Rule execution gating (enabled, platforms, disabledRules, missing config, precondition) | tests/engine.test.ts | `runRules` skip cases | Yes |
| Rule result shape and error handling (not determinable, unexpected, non-Error) | tests/engine.test.ts | `runRules` | Yes |
| Overall status roll-up (prio 1/2/3, prio 0 ignored, none) | tests/core-helpers.test.ts | `computeStatus` | Yes |
| HTTP error semantics and number type check | tests/core-helpers.test.ts | `falseOn404`, `requireNumber` | Yes |
| Rule registry and plugin loading/validation | tests/core-helpers.test.ts | `RuleRegistry`, `loadPluginRules`, `assertRule` | Yes |
| Reference config.json (41 rules) and repos.json validate | tests/validate.test.ts | `reference config` | Yes |
| Schema violations and unknown keys reported together | tests/validate.test.ts | `validateConfigData` | Yes |
| Plugin rules / `pluginRules` accepted by schema | tests/validate.test.ts | `validateConfigData` | Yes |
| repos.json cross-check of rule ids, owner patterns, GitLab sub groups | tests/validate.test.ts | `validateReposData` | Yes |
| JSON and YAML parsing | tests/validate.test.ts | `parseConfigText` | Yes |
| Token required per used host | tests/validate.test.ts | `requireTokens` | Yes |
| HTTP client: retry on 429/rate limit, give-up limits, text bodies, errors | tests/providers.test.ts | `HttpClient` | Yes |
| Pagination via Link header and x-next-page, POST | tests/providers.test.ts | `HttpClient.getAll`, `request` | Yes |
| GitHub provider: project normalization/caching, lists, files, readme, pages, community, branch protection | tests/providers.test.ts | `GitHubProvider` | Yes |
| GitLab provider: project, license mapping, issue counts, files, README, health computation, protection | tests/providers.test.ts | `GitLabProvider` | Yes |
| Repo pre-check and provider factory | tests/providers.test.ts | `precheck`, `createProvider` | Yes |
| Built-in registry contains rules 1-19 | tests/rules-1-19.test.ts | `createBuiltInRegistry` | Yes |
| rule1/rule2 branch counts, bot-branch ignore, protected patterns | tests/rules-1-19.test.ts | `rule1`, `rule2` | Yes |
| rule3 share of open issues, since date, pull requests, no issues, issues disabled | tests/rules-1-19.test.ts, tests/providers.test.ts | `rule3`, `countIssuesSince` | Yes |
| rule4 contributors, bot exclusion | tests/rules-1-19.test.ts | `rule4` | Yes |
| rule5 license allow list (GH exact, GL case-insensitive); MIT, Apache-2.0, ISC, MPL-2.0, EPL-2.0 and OSC-1.0 by default | tests/rules-1-19.test.ts | `rule5` | Yes |
| rule5 reads the license from package.json only if the platform recognizes none; only a plain choice (`A OR B`) is resolved; a failure names the license | tests/rules-1-19.test.ts | `rule5` | Yes |
| rule6 wiki flag and content | tests/rules-1-19.test.ts | `rule6` | Yes |
| rule6 `onDisabled: pass`: a disabled wiki passes without a page check, an enabled wiki needs pages (reference config) | tests/rules-1-19.test.ts | `rule6` | Yes |
| rule7-9 forks, stars, watchers incl. type checks, rule9 GitHub only | tests/rules-1-19.test.ts | `rule7`, `rule8`, `rule9` | Yes |
| rule10 archived/disabled/public | tests/rules-1-19.test.ts | `rule10` | Yes |
| rule11 README length (trimmed) | tests/rules-1-19.test.ts | `rule11` | Yes |
| rule12 releases, pre-releases | tests/rules-1-19.test.ts | `rule12` | Yes |
| rule13 health percentage and required files | tests/rules-1-19.test.ts | `rule13` | Yes |
| rule14 protection, rulesets, hardening, GitLab differences | tests/rules-1-19.test.ts | `rule14` | Yes |
| rule15/rule16 project age and last activity (reference config: code activity within 365 days) | tests/rules-1-19.test.ts | `rule15`, `rule16` | Yes |
| rule17 npm downloads, repository link, error mapping, missing package | tests/rules-1-19.test.ts | `rule17` | Yes |
| rule18 file check (search paths, non-empty, exact name) | tests/rules-1-19.test.ts | `rule18`, `fileExists` | Yes |
| rule18 owner-wide SECURITY.md (GitHub `.github` repo) unless `includeOrgDefaults` is off; not on GitLab | tests/rules-1-19.test.ts | `rule18` | Yes |
| rule19 website check incl. Pages status and SSRF block | tests/rules-1-19.test.ts | `rule19` | Yes |
| Website reachability: redirects, HEAD/GET fallback, retries, private IPs | tests/web-npm.test.ts | `checkWebsite`, `isPrivateIp`, `normalizeUrl` | Yes |
| npm URL normalization and API readers | tests/web-npm.test.ts | `normalizeRepoUrl`, `npmDownloads`, `npmPackument` | Yes |
| npm version dates: only versions that still exist, `created`/`modified` dropped, pre-releases marked | tests/web-npm.test.ts | `npmPackument` | Yes |
| All built-in rules registered, one per reference config entry | tests/rules-1-19.test.ts | `createBuiltInRegistry` | Yes |
| rule20 CI config and run success rate | tests/rules-20-39.test.ts | `rule20` | Yes |
| rule20 reference config: at least 60 % of the last 6 runs | tests/rules-20-39.test.ts | `rule20` | Yes |
| rule21 PR/MR checks, onNoPullRequests | tests/rules-20-39.test.ts | `rule21` | Yes |
| rule21 accepts 3 of 5 checked PRs by default (60 %) | tests/rules-20-39.test.ts | `rule21` | Yes |
| any/all combination of checks with not-determinable handling | tests/rules-20-39.test.ts | `combineChecks` | Yes |
| rule22 precondition and checks; rule39 update configs and code scanning | tests/rules-20-39.test.ts | `rule22`, `rule39` | Yes |
| rule23 boards, rule24 health | tests/rules-20-39.test.ts | `rule23`, `rule24` | Yes |
| rule25 issue templates (GH dir/single/org defaults, GL md only) | tests/rules-20-39.test.ts | `rule25` | Yes |
| rule26 old issues, rule32 response time, rule37 closure rate | tests/rules-20-39.test.ts | `rule26`, `rule32`, `rule37` | Yes |
| rule32 passes `excludeTeam` and, on GitHub, the active maintainers plus the authors of merged PRs (no bots) to the provider | tests/rules-20-39.test.ts | `rule32` | Yes |
| Vulnerability sources are asked again after a temporary error | tests/rules-20-39.test.ts | `loadVulns`, `rule27`, `rule28` | Yes |
| CVSS v3 scoring and OSV classification; rule27/28 sources, precondition, outages | tests/rules-20-39.test.ts | `cvss3Score`, `countSeverities`, `rule27`, `rule28` | Yes |
| rule29 maintainers, rule31 cadence, rule38 activity | tests/rules-20-39.test.ts | `rule29`, `rule31`, `rule38` | Yes |
| rule29 reads further pages until enough maintainers are found or the period is covered; page limit = not determinable | tests/providers-ext.test.ts | `GitHubProvider.getActiveMaintainers` | Yes |
| rule29 says how many maintainers were found and who, without e-mail addresses | tests/rules-20-39.test.ts | `rule29` | Yes |
| Reason of a result: kept by the engine, stored, dropped by `default` overrides, translated or shown as text | tests/engine.test.ts, tests/storage.test.ts, tests/evaluate.test.ts, tests/ui-logic.test.ts, tests/i18n.test.ts | `runRules`, `toDetail`, `applyDefaults`, `hydrateResults`, `reasonText` | Yes |
| rule31 counts npm versions of the package (pre-releases excluded, larger count decides, 404 = none, other errors not determinable) | tests/rules-20-39.test.ts | `rule31` | Yes |
| rule30 OpenSSF Scorecard incl. onNoScore (reference config skips repos without a score) | tests/rules-20-39.test.ts | `rule30` | Yes |
| rule33 dependency freshness (semver ranges, limits, errors) | tests/rules-20-39.test.ts | `rule33` | Yes |
| rule34/rule35 community files with org defaults | tests/rules-20-39.test.ts | `rule34`, `rule35` | Yes |
| GitHub provider: CI, PR checks, alerts, GraphQL, search, commits | tests/providers-ext.test.ts | `GitHubProvider` | Yes |
| GitHub issue responses: team and bot issues skipped before the limit; active maintainers labelled CONTRIBUTOR count as team; owner-wide default file in the `.github` repo | tests/providers-ext.test.ts | `GitHubProvider.getIssueResponses`, `GitHubProvider.hasOwnerDefaultFile` | Yes |
| GitHub merged PR authors: since a date, newest first, bots marked, one shared GraphQL request | tests/providers-ext.test.ts | `GitHubProvider.listMergedChangeRequestAuthors` | Yes |
| GitLab provider: CI, MR pipelines, boards, issue counts, GraphQL alerts, maintainers, responses | tests/providers-ext.test.ts | `GitLabProvider` | Yes |
| GitLab issue responses skip issues of members (Developer+) and bots before the limit; no owner-wide default files | tests/providers-ext.test.ts | `GitLabProvider.getIssueResponses`, `GitLabProvider.hasOwnerDefaultFile` | Yes |
| GitLab merged MR authors: since a date, newest first, bots marked | tests/providers-ext.test.ts | `GitLabProvider.listMergedChangeRequestAuthors` | Yes |
| SSRF: public-unicast-only IP filter and connect-time DNS pinning | tests/web-npm.test.ts | `isPrivateIp`, `guardedLookup` | Yes |
| Evaluation run writes index and project files, appends history | tests/evaluate.test.ts | `runEvaluation` | Yes |
| Unreachable project recorded once, other projects continue | tests/evaluate.test.ts | `runEvaluation` | Yes |
| Invalid config / missing tokens abort before any API call | tests/evaluate.test.ts | `runEvaluation` | Yes |
| Plugin rules from config-listed module paths; warning for config without implementation | tests/evaluate.test.ts | `runEvaluation`, `loadPluginRules` | Yes |
| repos.json `default` overrides and `disabledRules` | tests/evaluate.test.ts | `applyDefaults`, `runEvaluation` | Yes |
| History cap, project ids, result counts, CLI args | tests/evaluate.test.ts | `addHistory`, `projectId`, `countResults`, `parseArgs` | Yes |
| GitHub Actions workflows (ci, evaluate, deploy) run end to end | - | manual: run workflows on GitHub | No |
| Change since previous run, failure counts, rule id ordering (UI logic) | tests/ui-logic.test.ts | `changeOf`, `failureCounts`, `compareRuleIds` | Yes |
| Date formatting per locale | tests/ui-logic.test.ts | `formatDate` | Yes |
| Data loader caching and retry after failure | tests/ui-logic.test.ts | `loadJson` | Yes |
| Projects page: overview cards, filter, navigation | - | UI test, not implemented by decision | No |
| Project / Evaluation / Rules / Rule pages render and navigate | - | UI test, not implemented by decision | No |
| Charts (donut, bars, trend) render marks and tooltips | - | UI test, not implemented by decision | No |
| Locales (en, de, pt-BR) have identical keys and placeholders | tests/i18n.test.ts | `locales` | Yes |
| No rule type has the name of a project status ("Not Scored" instead of "Conditional") | tests/i18n.test.ts | `messages` | Yes |
| All 41 rules translated; English texts match config/config.json | tests/i18n.test.ts | `locales` | Yes |
| Locale detection (stored, browser languages, fallback) and rule text lookup | tests/i18n.test.ts | `detectLocale`, `ruleText` | Yes |
| Theme preference to Horizon theme name | tests/i18n.test.ts | `themeName` | Yes |
| Theme and language switcher, persistence, `lang` attribute | - | UI behavior, verified manually in Chrome (light/dark, en/de/pt-BR); no UI tests by decision | No |
| Keyboard navigation, focus handling, skip link, screen reader labels | - | UI behavior, verified manually; no UI tests by decision | No |
| Whole-project verification: `npm run lint`, `npm run test:coverage` (>= 70%), `npm run build` | - | CI workflow `ci.yml` | Yes |
| Octokit client: token sent, errors mapped to HttpError, pagination and maxPages, GraphQL failures | tests/providers-ext.test.ts | `createGitHubApi` | Yes |
| Rate-limit waiting by the throttling plugin against the real GitHub API | - | needs a real token and quota; verify manually | No |
| Token loading from `.env` and `docs/GITHUB-TOKEN.md` steps | - | manual: follow the guide once with a real token | No |
| Keychain read: service/account, not found, access denied, other platforms | tests/keychain.test.ts | `readKeychainToken` | Yes |
| Keychain store without secret in arguments, delete, status without reading secrets | tests/keychain.test.ts | `storeKeychainToken`, `deleteKeychainToken`, `keychainStatus` | Yes |
| Environment wins over Keychain; Keychain read only for missing tokens; source logged without value | tests/keychain.test.ts | `withKeychainTokens` | Yes |
| `npm run token` commands and usage errors | tests/keychain.test.ts | `runTokenCommand` | Yes |
| Needed tokens derived from repos.json; missing-token hint | tests/keychain.test.ts | `neededTokens`, `requireTokens` | Yes |
| Real `security` returns "not found" (read-only smoke test, macOS only) | tests/keychain.test.ts | `securityRun` | Yes |
| Storing a token via the real hidden prompt and reading it back with the permission dialog | - | interactive; verify manually on a Mac | No |
| Score: share of what green needs; 100 exactly for green, tolerated failures cost nothing, prio 0 ignored, stored with each run | tests/variants.test.ts, tests/storage.test.ts | `computeScore`, `summarize` | Yes |
| Status with informative tolerance (0 default, up to N failures stay green) | tests/variants.test.ts | `computeStatus` | Yes |
| Status with optional tolerance: up to N optional failures stay green or blue, a mandatory failure stays red (ADR-008) | tests/variants.test.ts | `computeStatus` | Yes |
| Built-in variant takes its tolerances from `config.scoring` (missing = 0); the default run stores them | tests/variants.test.ts, tests/evaluate-variants.test.ts | `builtinVariantInfo`, `runEvaluation` | Yes |
| Variant merge, type counts, diff to base, id slug | tests/variants.test.ts | `mergeVariant`, `countByType`, `diffVariant`, `slugifyVariantName` | Yes |
| Variant file validation (defaults, ids, unknown rules/keys, tolerance range) | tests/variants.test.ts | `validateVariantData` | Yes |
| Repository URL parsing and rejection reasons (GitHub, GitLab, sub groups, unsupported) | tests/variants.test.ts | `parseRepoUrl` | Yes |
| Variant files: save, load, list, delete, invalid file | tests/evaluate-variants.test.ts | `saveVariant`, `loadVariants`, `deleteVariant` | Yes |
| Variants stored as YAML: saving replaces the file with JSON, deleting removes it, a file that cannot be removed is an error; the API changes, links and deletes them | tests/evaluate-variants.test.ts, tests/server.test.ts | `saveVariant`, `deleteVariant`, `/api/variants` | Yes |
| Evaluation with variants: default, one variant, `all`, only projects, ad hoc, progress, unknown ids, tokens only for evaluated projects | tests/evaluate-variants.test.ts | `runEvaluation` | Yes |
| `variants.json` snapshot and index keeps projects not re-evaluated | tests/evaluate-variants.test.ts | `buildVariantsData`, `rebuildIndex` | Yes |
| Local server security: foreign Host/Origin, non-JSON bodies, malformed JSON, id validation | tests/server.test.ts | `createApp` (security middleware) | Yes |
| Requests that are too large (413) or have an invalid address (400) are not reported as server errors | tests/server.test.ts | `createApp` (error handler) | Yes |
| Projects API: add (A3), validation errors (A4), duplicate, edit, URL locked, delete with variant unlink, empty list (A5) | tests/server.test.ts | `/api/projects` | Yes |
| Adding or importing a project keeps the runs of existing result files; a damaged summary stops it before anything is written; after a deletion in the app it starts without runs | tests/server.test.ts | `POST /api/projects`, `POST /api/import` | Yes |
| Local server prepares an empty data folder: projects of `repos.json` as "not evaluated", rules; existing results stay | tests/server.test.ts | `createApp` | Yes |
| Local server writes `variants.json` at the start only if its content changes | tests/server.test.ts | `createApp` | Yes |
| Variants API: create with unique ids, update, link/unlink, delete, validation, variants.json refresh | tests/server.test.ts | `/api/variants` | Yes |
| Evaluate API: job progress and summary, variant run, ad hoc run, failure, busy, unknown job, fresh /data | tests/server.test.ts | `/api/evaluate`, `/api/jobs` | Yes |
| Evaluate API: project ids that are not a list are rejected and start no evaluation | tests/server.test.ts | `POST /api/evaluate` | Yes |
| Variants and ad hoc API accept and validate `optionalTolerance` (range, type); ad hoc runs store it | tests/server.test.ts | `/api/variants`, `/api/evaluate` | Yes |
| Scoring editor with optional and informative tolerance on Test Project, Variant and Test Run pages | - | UI, not tested (no UI tests) | No |
| API refuses custom, look-alike and plain-HTTP hosts so the token cannot leak | tests/server.test.ts | `POST /api/projects` | Yes |
| Flavor detection (server JSON vs 404/HTML/network error) and API client errors | tests/ui-api.test.ts | `detectCapabilities`, `request` | Yes |
| App shell: brand, flavor chip, four tabs, job strip, toasts | - | UI, verified manually; no UI tests by decision | No |
| Projects page (A1-A5): cards, table, add dialog with live parsing, validation and duplicate errors, empty state | - | UI, verified manually against the mock with the local server; no UI tests by decision | No |
| Failed checks per type and score delta between runs | tests/ui-logic.test.ts | `failedByType`, `scoreDelta` | Yes |
| Project page (B1-B7): header facts, repository, trend, history with variant and M/O/I, linked variants, edit/delete dialogs, busy strip | - | UI, verified manually against the mock; no UI tests by decision | No |
| Deep copy of reactive data for editors | tests/ui-logic.test.ts | `clone` | Yes |
| Test Run page: results always belong to the run in the header, also when switching quickly | - | UI, verified manually in the browser with a delayed result file; no UI tests by decision | No |
| Job label uses the variant name | tests/server.test.ts | `POST /api/evaluate` | Yes |
| Test Project (C1-C8): project select/URL, variant select, check editor with parameters, scoring, save/update variant, run | - | UI, verified manually with the local server (ad hoc, saved variant, run, redirect); no UI tests by decision | No |
| Results helpers: flatten runs, period ranges, run filters (period/variant/project), time ticks, failures per check | tests/ui-logic.test.ts | `flattenRuns`, `periodRange`, `filterRuns`, `timeTicks`, `failuresInRuns` | Yes |
| Results dashboard (D1-D6): filters, KPIs, timeline, trend, donut, failed checks, runs table, empty state | - | UI, verified manually against the mock; no UI tests by decision | No |
| Test Project page: unsaved check settings stay when an evaluation ends | - | UI, verified manually in the browser with a failed job; no UI tests by decision | No |
| Ad hoc run settings are stored with the run; saving them as a variant relabels the run | tests/evaluate-variants.test.ts, tests/server.test.ts | `runEvaluation` (ad hoc settings), `POST /api/variants` with `relabelRun` | Yes |
| Test Run page (E1-E4): facts with score delta and variant, KPI tiles per type, condition column, Run Again, Save as Variant | - | UI, verified manually with the local server (ad hoc run then save as variant); no UI tests by decision | No |
| Test Suite and Check pages (F1-F4): tabs All and per project type as a filter, number of checks per type with effect in the tab panel (following the tab), search, type filter, check detail with effect and latest results | - | UI, verified manually against the mock; no UI tests by decision | No |
| Reserved variant ids (`all`, `adhoc`, `new`, `default`): a new variant gets another id, a variant file is rejected | tests/server.test.ts, tests/variants.test.ts | `POST /api/variants`, `loadVariants` | Yes |
| Variants list and editor (G1-G7): counts, tolerance, linked projects with link/unlink, unsaved footer, new, duplicate, delete, run for linked projects | - | UI, verified manually with the local server; no UI tests by decision | No |
| Description of a variant: sent empty it is removed, not sent it is kept | tests/server.test.ts | `PUT /api/variants/:id` | Yes |
| Removing the description on the Variant page | - | UI, verified manually in the browser; no UI tests by decision | No |
| Fallback to the built-in variant when variants.json is missing | tests/ui-logic.test.ts | `loadVariantsData` | Yes |
| Read-only flavor shows all screens without write controls (static preview) | - | verified manually with `npm run preview`; no UI tests by decision | No |
| Dark theme and 400px layouts of all screens: no console errors, no horizontal overflow | - | verified manually with headless Chrome; no UI tests by decision | No |
| Safe Markdown rendering of notes (headings, lists, code, links, XSS cases) | tests/markdown.test.ts | `renderMarkdown`, `escapeHtml` | Yes |
| Notes API: save as .md, serve via /data, empty removes, invalid/too long/unknown project/bad id, deleted with project | tests/server.test.ts | `PUT /api/projects/:id/notes` | Yes |
| Notes API: the maximum length also works with characters that need several bytes | tests/server.test.ts | `PUT /api/projects/:id/notes` | Yes |
| Order-independent config comparison for the "Adjusted" tag | tests/ui-logic.test.ts | `stableStringify` | Yes |
| German UI: dialogs, buttons and selects work (UI5 language set before components load); verified with real mouse input in headless Chrome | - | UI, manual; no UI tests by decision | No |
| GitHub Pages status: only `errored` is "not ready" (null/built/building continue to the HTTP check) | tests/providers.test.ts | `GitHubProvider.getPagesUrl` | Yes |
| GitHub wiki pages over git smart HTTP: 200 = pages, 401/404 = none, no request when the wiki is disabled, asked once; private repo or other status not determinable | tests/providers.test.ts | `GitHubProvider.hasWikiPages` | Yes |
| rule19 checks a URL that is both homepage and Pages site only once | tests/rules-1-19.test.ts | `rule19` | Yes |
| Run ids, summary/slim conversion, deterministic legacy conversion, failed counts per type | tests/storage.test.ts | `runIdFor`, `summarize`, `toDetail`, `legacyToNew`, `failedTypeCounts` | Yes |
| JSON formatting: valid JSON, small objects on one line, tricky strings | tests/storage.test.ts | `formatJson` | Yes |
| One file per run plus summary, small run files, retention, single delete, idempotent migration, project removal | tests/storage.test.ts | `addRun`, `deleteRun`, `migrateProject`, `readSummary`, `removeProject` | Yes |
| Evaluation keeps all runs by default and prunes with `retention.maxRunsPerProject`; schema validation of `retention` | tests/storage.test.ts | `runEvaluation`, `validateConfigData` | Yes |
| Delete-run API (index updated, 404, bad ids) and project folder removal | tests/server.test.ts | `DELETE /api/projects/:id/runs/:runId` | Yes |
| UI loaders: new layout, legacy fallback, invalid run ids; hydrate slim results with rule titles | tests/ui-logic.test.ts | `loadProject`, `loadRun`, `hydrateResults` | Yes |
| Project, Run (Previous/Next by run id, Delete Run), Results, Check pages on new and legacy data | - | UI, verified manually with real mouse input in headless Chrome; no UI tests by decision | No |
| Progress per check: reported before each applicable rule (done of total), disabled rules skipped | tests/engine.test.ts, tests/evaluate-variants.test.ts | `runRules` (`onRule`), `runEvaluation` (`onProgress`) | Yes |
| Project table sorting: default newest first, per column, first direction and toggle, input unchanged | tests/ui-logic.test.ts | `sortProjects`, `nextProjectSort` | Yes |
| Job strip shows the running check; sortable table headers in the projects table | - | UI; no UI tests by decision | No |
| SBOM production packages from the lockfile: nested versions, aliases, required and optional peers, optional packages, missing entries | tests/sbom.test.ts | `productionPackages` | Yes |
| SBOM production filtering for CycloneDX and SPDX, incomplete SBOM rejected | tests/sbom.test.ts | `filterCycloneDx`, `filterSpdx` | Yes |
| SBOM files for both scopes and formats, npm call, scope argument | tests/sbom.test.ts | `generateSboms`, `runNpm`, `parseScopes` | Yes |
| SBOM entries repeated by npm 10 are removed | tests/sbom.test.ts | `dedupeCycloneDx`, `dedupeSpdx` | Yes |
| CI uploads the SBOM artifact | - | manual: run the workflow on GitHub | No |
| Parallel rules: limit, result order, default of one, state events with skip reasons and errors | tests/engine.test.ts | `runRules` (`concurrency`, `onState`) | Yes |
| Detailed evaluation events per project; no result line in the log then | tests/evaluate-variants.test.ts | `runEvaluation` (`onEvent`) | Yes |
| CLI options `--quiet`, `--parallel`, usage errors | tests/evaluate.test.ts | `parseArgs`, `parseParallel` | Yes |
| Progress view: counters, grouping, fitting the terminal, redraw, CI lines, summary, colors, control characters | tests/reporter.test.ts | `ruleCounter`, `renderProject`, `ProgressReporter`, `processTerminal` | Yes |
| CLI entry wiring of the progress view (timer, library warnings) | - | manual run of `npm run evaluate` | No |
| Project types: known values, rule applies to all or only the listed types | tests/project-types.test.ts | `isProjectType`, `appliesToProjectType` | Yes |
| Rules are skipped by project type, priority unchanged; type stored with the project | tests/engine.test.ts, tests/evaluate.test.ts | `runRules`, `runEvaluation` | Yes |
| Schema: required repository type, valid `projectTypes` per rule, restricted rules of the reference config (release rules not for guidance, documentation for all; wiki not for guidance) | tests/validate.test.ts | `validateReposData`, `validateConfigData` | Yes |
| Projects API: type required, stored and changeable | tests/server.test.ts | `POST /api/projects`, `PUT /api/projects/:id` | Yes |
| Projects API: the URL of a project in a GitLab sub group is recognized when editing | tests/server.test.ts | `PUT /api/projects/:id` | Yes |
| Project table filter by type; rules that apply to a type | tests/ui-logic.test.ts | `filterProjects`, `rulesForType` | Yes |
| Type in dialog, project list and page, rule pages, check editor | - | UI, checked with headless Chrome screenshots; no UI tests by decision | No |
| GitHub project boards: `null` entries in the board list are ignored; missing list is not determinable | tests/providers.test.ts | `GitHubProvider.countBoards` | Yes |
| Time limit of a request: headers and body, 204, abort, other errors, no query in the message | tests/timeout.test.ts | `withTimeout` | Yes |
| Time limit in GitHub (REST, pagination, GraphQL), GitLab and rule requests; rate-limit waits not counted; engine and pre-check messages | tests/timeout.test.ts | `createGitHubApi`, `HttpClient`, `createProvider`, `precheck`, `runRules` | Yes |
| An evaluation goes on when one project does not answer | tests/evaluate.test.ts | `runEvaluation` | Yes |
| `--timeout` option | tests/timeout.test.ts | `parseTimeout` | Yes |
| `timeout-minutes` of the workflows | - | manual: GitHub Actions | No |
| Target route of a clicked table row | tests/ui-logic.test.ts | `rowTarget` | Yes |
| A click or Enter on a table row opens its detail page; buttons and links in the row keep their own target | - | UI, checked with real mouse input in headless Chrome; no UI tests by decision | No |
| rule40 README has content: 10 characters, whitespace, no README, default | tests/rules-1-19.test.ts | `rule40` | Yes |
| README read once per provider (rule11 and rule40), counted once in the API cost | tests/providers.test.ts, tests/apiCost.test.ts | `getReadmeText`, `estimateApiCost` | Yes |
| Three project types: license for components only, code rules also for tooling | tests/project-types.test.ts, tests/evaluate.test.ts, tests/validate.test.ts | `appliesToProjectType`, `runEvaluation`, reference config | Yes |
| Stored data with an unknown project type is loaded as untyped | tests/project-types.test.ts, tests/ui-logic.test.ts | `withKnownType`, `withKnownRuleTypes`, `loadIndex`, `loadProject`, `loadRules` | Yes |
| The local server writes `variants.json` in the same JSON format as the command line | tests/server.test.ts | `createApp` (variant routes), `writeJson` | Yes |
| Command line entry: usage, configuration and unexpected errors, quiet summary, progress view | tests/main.test.ts | `main` (CLI) | Yes |
| Server entry: loopback address, free port, port already taken | tests/main.test.ts | `main` (server) | Yes |
| `npm start` builds the app and starts the local server; options after `--` reach the server | - | manual: `npm start -- --port 5199`, then `GET /api/capabilities` and `/` | No |
| Every wrapper of the local API sends the right method, path and body | tests/ui-api.test.ts | `api`, `request` | Yes |
| Deployment depends on the checks and builds exactly the checked commit | tests/workflows.test.ts | `deploy.yml`, `ci.yml` | Yes |
| The workflows run on GitHub, and a failing test blocks the deployment | - | manual: GitHub Actions | No |
| Token variables per host: public hosts, custom hosts and ports, unique names, https only, no fallback | tests/tokens.test.ts | `tokenVariable`, `tokenFor` | Yes |
| Missing tokens are named per host; Keychain only for public hosts; `http` rejected in repos.json | tests/tokens.test.ts | `requireTokens`, `neededTokens`, `validateReposData` | Yes |
| A token never reaches another host: custom host, next-page link, redirect (real connections) | tests/tokens.test.ts | `createProvider`, `withOriginGuard`, `HttpClient` | Yes |
| Triggers: every push to main deploys without path filter, other branches are checked on push, pull requests only from forks, only the deployment publishes | tests/workflows.test.ts | `deploy.yml`, `ci.yml`, `evaluate.yml` | Yes |
| The result commit of the evaluation is rebased onto the current branch before the push | tests/workflows.test.ts | `evaluate.yml` | Yes |
| Only the checkout of the commit job gets the deploy key, from its own environment, and a push with it does not deploy twice | tests/workflows.test.ts | `evaluate.yml` | Yes |
| The evaluation runs with a read-only token and no stored credentials; only the commit job writes, runs no npm code, accepts only JSON/Markdown result files and is followed by the deployment | tests/workflows.test.ts | `evaluate.yml` | Yes |
| Rule ids in variants and repos.json must be own keys of `config.rules` (`constructor`, `toString`, `__proto__` are rejected) | tests/variants.test.ts, tests/validate.test.ts | `validateVariantData`, `validateReposData` | Yes |
| An `Origin` header that is not a URL (`null`, `file://`) is refused with 403 | tests/server.test.ts | `createApp` (security middleware) | Yes |
| A damaged result file is reported with its path, never read as missing; other read errors are passed on | tests/storage.test.ts | `readSummary`, `migrateProject` | Yes |
| An evaluation stops on a damaged result file before the first API call and changes nothing | tests/storage.test.ts, tests/main.test.ts | `runEvaluation`, `main` (CLI) | Yes |
| Atomic writes: parallel writers, no temp file left behind | tests/storage.test.ts | `writeFileAtomic` | Yes |
| Writes during an evaluation are rejected (409), notes stay editable, parallel writes are not lost | tests/server.test.ts | `createApp` | Yes |
| Writes run one after the other, also after a failure | tests/queue.test.ts | `createQueue` | Yes |
| The server names a damaged result file; its project can still be deleted | tests/server.test.ts | `createApp` | Yes |
| A damaged result file of another project stops a change before anything is written (projects, import, runs, tags, relabelled run) | tests/server.test.ts | `createApp` | Yes |
| A rejected token stops the run before results are written; a run in which no project could be read fails | tests/evaluate.test.ts, tests/main.test.ts | `runEvaluation`, `main` | Yes |
| An unreachable GitLab host is an HTTP 503 error; the run goes on and writes the index | tests/providers.test.ts, tests/evaluate.test.ts | `HttpClient`, `precheck`, `runEvaluation` | Yes |
| Server errors shown in the language of the user (`busy`) | tests/ui-api.test.ts | `setErrorTranslation`, `request` | Yes |
| The message about a running evaluation appears translated in the app | - | UI; no UI tests by decision | No |
| GitLab issue numbers come from one statistics request, also above 10,000 issues; an answer without numbers is not determinable | tests/providers.test.ts, tests/providers-ext.test.ts | `countIssuesSince`, `countOldIssues`, `countIssueClosure` | Yes |
| GitLab maintainers: one person counted once across merges and commits; different people and accounts stay apart | tests/providers-ext.test.ts | `getActiveMaintainers`, `distinctPeople` | Yes |
| Variant and ad hoc thresholds must match the config schema; the example variant (`tests/fixtures/variants`) and all committed variant files are valid, no variant at all is fine | tests/variants.test.ts, tests/server.test.ts | `loadVariants`, `validateVariantData`, `validateAdHoc`, `createApp` | Yes |
| A command runs when started from a path with spaces or through a link | tests/entry.test.ts | `isEntryPoint` | Yes |
| Requests several rules share are sent once per repository; a failed one is tried again | tests/memo.test.ts | `createMemo`, `GitHubProvider`, `GitLabProvider` | Yes |
| API cost counts shared requests (branches, releases, community profile, README, alerts) once | tests/apiCost.test.ts | `estimateApiCost` | Yes |
| The config schema in RULES.md equals `config.schema.json` | tests/validate.test.ts | `reference config` | Yes |
| Status donut as a filter: several statuses at once, combined with the search; segment shapes | tests/ui-logic.test.ts | `toggled`, `filterProjects`, `donutArc` | Yes |
| Project filter of the results: all selected equals no filter, unknown ids are dropped | tests/ui-logic.test.ts | `appliedSelection` | Yes |
| Most frequent failures leave out rules that are not scored | tests/ui-logic.test.ts | `failureCounts` | Yes |
| Projects of the card Score by Project: latest, top, average and worst 10 | tests/ui-logic.test.ts | `selectScores` | Yes |
| Newest run per variant, dashboard key figures, API cost of the next test | tests/ui-logic.test.ts | `lastRunOfVariant`, `runKpis`, `nextRunApiCost`, `knownVariantIds` | Yes |
| Development server serves only files inside `data/`: no neighboring folder, no folder itself, invalid addresses are not found | tests/storage.test.ts | `servedFile` | Yes |
| App state: flavor, toasts, job polling, resuming a running job | tests/ui-state.test.ts | `initFlavor`, `toast`, `startEvaluation`, `startEvaluationAndWait`, `resumeJob`, `dismissJob` | Yes |
| Project tabs: restored from the session, opened, closed, without storage | tests/ui-open-tabs.test.ts | `openProject`, `closeProject`, `refreshName` | Yes |
| Project and tag tabs share one order: a new tab is always appended at the end (ADR-008) | tests/ui-open-tabs.test.ts, tests/ui-logic.test.ts | `openTag`, `closeTag`, `openTabIn`, `closeTabIn` | Yes |
| Tag syntax, cleaning of user input, case-insensitive comparison and existing spelling (ADR-008) | tests/tags.test.ts | `isTag`, `normalizeTags`, `sameTag`, `canonicalTag`, `hasTag` | Yes |
| Overall status of a tag: worst tested status wins, untested projects ignored, `none` only if none tested; per-tag summary sorted by name | tests/tags.test.ts | `aggregateStatus`, `countStatuses`, `summarizeTags`, `allTags` | Yes |
| repos.json accepts valid tags and rejects invalid, duplicate and too many tags | tests/tags.test.ts | `validateReposData` | Yes |
| Tags API: tags of a new or edited project (existing spelling, cleared, kept), invalid lists, add to several projects, remove from one, delete everywhere, bad ids, too many tags, rejected during an evaluation, kept in index.json after a run | tests/server.test.ts | `createApp` | Yes |
| Projects filtered by tag and found by tag text | tests/ui-logic.test.ts | `filterProjects` | Yes |
| Checks found by rule number (exactly this rule), name, description or threshold | tests/ui-logic.test.ts | `searchRules` | Yes |
| Checks per project type on the Test Suite: all without a type, checks without project types in every type, enabled checks counted per priority | tests/ui-logic.test.ts | `rulesOfType`, `prioCounts` | Yes |
| Test All of a list (Projects page, tag page): one job per variant, stops at a failed job | tests/ui-state.test.ts | `testProjects` | Yes |
| Tag API wrappers encode the tag in the path | tests/ui-api.test.ts | `api.tagProjects`, `api.untagProject`, `api.deleteTag` | Yes |
| Tags overview, tag page, tag tabs, tag filter and tag editing in the project dialog | - | UI; no UI tests by decision | No |
| package.json: four dependency fields read once with the first kind, errors for invalid JSON, no object, no or too many dependencies (ADR-007) | tests/package-json.test.ts | `parsePackageJson` | Yes |
| Dependency specs: registry, npm alias, Git forms, local paths, tarballs; repository references in all common forms; tag from the package name; project type per dependency type | tests/package-json.test.ts | `classifySpec`, `repoFromReference`, `tagFromPackageName`, `defaultProjectType` | Yes |
| Packages of one repository become one project with the registry package named like the repository; an `npm:` alias gives the real package, a Git-only repository none | tests/package-json.test.ts | `groupByRepository`, `resolveDependency` | Yes |
| Resolution through the npm registry: scoped names and aliases, Git specs without registry, every reason a dependency cannot be imported; request check; limited parallel calls | tests/package-json.test.ts | `resolveDependency`, `dependencyList`, `mapLimited` | Yes |
| Import API: resolve with monorepo grouping and existing projects; one write with type, npm package and tags; existing projects only tagged; invalid URL, type or owner and too many tags skipped; no tags; bad requests; rejected during an evaluation | tests/server.test.ts | `createApp` | Yes |
| Wizard selection per dependency type (all, some, none) and tag choice without duplicates | tests/ui-logic.test.ts | `kindSelection`, `selectKind`, `importTags` | Yes |
| Import wizard steps, file upload, selection table, tag step and review | - | UI; no UI tests by decision | No |
| Built-in variant and instance URLs have one definition | tests/variants.test.ts | `builtinVariantInfo`, `ruleSettings`, `webUrl` | Yes |
| Rule texts per rule id in three languages; a rule id without texts (removed or plugin rule) shows the stored text | tests/i18n.test.ts | `ruleText` | Yes |
| rule41 license present: recognized license, license files, REUSE folder; rule45 organization, rule46 not a fork | tests/rules-41-49.test.ts | `rule41`, `rule45`, `rule46` | Yes |
| rule42 changelog: release notes of the newest release first, changelog files in the search paths | tests/rules-41-49.test.ts | `rule42` | Yes |
| rule43 npm package maintained: deprecation, age, 404 and errors, missing package | tests/rules-41-49.test.ts | `rule43` | Yes |
| rule44 bus factor: share of the top contributor, bots, no commits | tests/rules-41-49.test.ts | `rule44` | Yes |
| rule47 documentation: docs folders, homepage, Pages, acceptWebsite, long README for guidance projects | tests/rules-41-49.test.ts | `rule47` | Yes |
| rule48 npm license matches the repository license | tests/rules-41-49.test.ts | `rule48` | Yes |
| rule49 merged feature branches: 5 merged requests of people in 365 days by default, bots excluded unless `excludeBots: false`, `min` and `days` honored | tests/rules-41-49.test.ts | `rule49` | Yes |
| API cost: rule32 and rule49 share one merged PR author list | tests/apiCost.test.ts | `estimateApiCost` | Yes |
| rule36 private vulnerability reporting: passes when enabled, GitHub only, informative for component and tooling | tests/rules-20-39.test.ts | `rule36` | Yes |
| Private vulnerability reporting setting: GitHub reads `enabled`, 403 and 404 count as not enabled, other errors propagate; GitLab returns false; one request | tests/providers-ext.test.ts, tests/apiCost.test.ts | `isPrivateVulnerabilityReportingEnabled`, `estimateRuleApiCost` | Yes |
| The npm registry document is loaded once for rule17, 43 and 48; a failed load is tried again | tests/rules-41-49.test.ts | `loadPackument` | Yes |
| npm registry: latest version, license (text or object), publication time, deprecation | tests/web-npm.test.ts | `npmPackument` | Yes |
| Contributor commits and release notes from both providers; contributors and Pages read once | tests/providers.test.ts, tests/memo.test.ts | `listContributors`, `listReleases`, `getPagesUrl` | Yes |
| Only the newest 300 releases are read; rule12 and rule31 are not determinable if older ones could decide | tests/providers.test.ts, tests/rules-1-19.test.ts, tests/rules-20-39.test.ts | `listReleases`, `releasesCapped`, `rule12`, `rule31` | Yes |
| API cost estimates the typical number of requests; the reference config matches the measured average | tests/apiCost.test.ts | `estimateRuleApiCost`, `estimateApiCost` | Yes |
| API cost of rules 41 to 48; contributors, Pages and releases shared | tests/apiCost.test.ts | `estimateApiCost` | Yes |
| Website: parts copied to root, `app/` and `reports/`, missing part rejected, old files removed; SBOM reports written; old reports removed but Allure history kept | tests/site.test.ts | `assembleSite`, `writeSbomReports`, `cleanReports` | Yes |
| Google Analytics removed from the Allure report, error if a reference is left | tests/site.test.ts | `stripAnalytics` | Yes |
| SBOM report: license assessment (OSI, copyleft, OR/AND), banner, escaping, only web links | tests/site.test.ts | `classifyLicense`, `renderSbomReport` | Yes |
| Deployment publishes the assembled website, and only the job without npm code may publish; dead links in the documentation fail the checks | tests/workflows.test.ts | `deploy.yml`, `ci.yml` | Yes |
| Homepage, quickstart and quality reports (en, de, pt-BR) | - | Website, checked in the browser; no UI tests by decision | No |
| Clean removes all generated artifacts and nothing else (results, tokens, dependencies, link targets stay) | tests/clean.test.ts | `clean`, `GENERATED_PATHS` | Yes |
| Notes: Unicode line separators are line breaks and do not stop the rendering; link addresses are not formatted | tests/markdown.test.ts | `renderMarkdown` | Yes |
| A job the restarted server does not know ends as failed instead of being polled forever | tests/ui-state.test.ts | `startEvaluationAndWait` | Yes |
| The local server keeps only the latest ten jobs | tests/jobs.test.ts | `JobManager` | Yes |
| Local server refreshes `rules.json` at the start only if the config changed | tests/server.test.ts | `createApp` | Yes |
| Unknown CLI options are rejected; months before a date end on the last day of a shorter month | tests/evaluate.test.ts, tests/rules-20-39.test.ts | `parseArgs`, `monthsBefore` | Yes |
| External GitHub Actions are pinned to a commit | tests/workflows.test.ts | `ci.yml`, `deploy.yml`, `evaluate.yml` | Yes |
| Project page: switching projects keeps unsaved notes with their project and never mixes data of two projects | - | UI; no UI tests by decision | No |
| Issue template "Add a project": requires the values that `repos.json` requires, tags optional, types and platforms as in the schema | tests/issue-templates.test.ts | `add-project.yml` | Yes |
