# Test overview

What is tested, where it is tested, and what is not automated yet. Every row with "Implemented: No" is a manual test with its steps. For the screens, [visual tests](#test-29) check that every page opens and looks right. The details of the screens are tested by hand.

## General assumptions

These apply to every test unless the test says otherwise.

### Automated tests

The visual tests have their own assumptions, see below.

- They run with `npm test`. `npm run test:coverage` also checks the coverage, which must be at least 70 %.
- They run in Node.js, without a browser. They do not test Vue components, only the logic these use. The screens are checked by the visual tests.
- They need no token and no internet connection. Answers of GitHub, GitLab, npm and websites are simulated.
- Some tests open real connections, but only to servers they start themselves on `127.0.0.1`.
- Files are written to temporary folders, never to `data/` or `config/`.
- Many tests use the real `config/config.json`, so a changed threshold can make a test fail.
- Rule tests use a fixed date (1 June 2026), so their results do not depend on the day.
- One test asks the real macOS Keychain for an entry that does not exist. It only runs on a Mac.

### Visual tests

- They run with `npm run test:visual` or in the test explorer of VS Code (extension Playwright Test). If the source has changed, the app is built first. They need Podman or Docker.
- The browser always runs in the same Linux container, on a Mac as well as on GitHub, so the screenshots fit everywhere.
- They use their own small set of projects and checks (`tests/visual/fixture.ts`), not `config/` or `data/`.
- All dates are fixed, and the clock of the browser always shows 15 June 2026, 12:00 UTC.
- There is no network. A request that the test does not know is an error.
- The window is 1280 x 1200 px. Only the visible part of a page is compared. Language is English and theme is light, unless the test says otherwise.

### Manual tests

- **Version:** the local server with write access. Start it with a copy of the data, because the tests add, change and delete projects:

  ```bash
  mkdir -p /tmp/cockpit-test && cp -R config data /tmp/cockpit-test/
  npm start -- --config /tmp/cockpit-test/config/config.json --repos /tmp/cockpit-test/config/repos.json --data /tmp/cockpit-test/data
  ```

- **Address:** <http://127.0.0.1:5174>.
- **Token:** needed for every test that runs an evaluation, see [GitHub token](GITHUB-TOKEN.md). Use small repositories, because one evaluation needs about 55 requests.
- **Command line:** `npm run evaluate` writes to `data/`. Add `-- --out /tmp/cockpit-test/data` to keep the committed results, and `--only <project id>` to evaluate a single project, for example `--only github.com__eslint__eslint`.
- **Data:** the committed results change with every evaluation. That is why the tests name no fixed numbers of projects or runs.
- **Browser:** a current version of Chrome with a window at least 1280 px wide, language English and theme "Light".
- **Start of a test:** each test starts on the Projects page and does not depend on another test.

## Tests per part of the app

`x`: automated tests, `m`: manual tests. `CI` stands for the workflows, the website and the reports. The sections below have the same numbers.

| Area | Core | Rules | Providers | CLI | Server | UI logic | Screens | CI |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| [1 - Status, score and next steps](#test-1) | x | | | x | | | x m | |
| [2 - Rule engine and plugins](#test-2) | x | | | x | | x | | |
| [3 - Configuration files](#test-3) | x | | | | | | | |
| [4 - Project types](#test-4) | x | | | x | | x | m | |
| [5 - Rules 1 to 19 and 40](#test-5) | | x | x | | | | | |
| [6 - Rules 20 to 39](#test-6) | | x | x | | | | | |
| [7 - Rules 41 to 49](#test-7) | | x | | | | | | |
| [8 - GitHub and GitLab access](#test-8) | x | x | x m | x | | | | |
| [9 - npm registry and websites](#test-9) | | | x | | | | | |
| [10 - Time limits](#test-10) | | | x | x | | | | |
| [11 - API cost](#test-11) | x | | | | | | | |
| [12 - Tokens](#test-12) | x | | | x m | | | | |
| [13 - Evaluation run and command line](#test-13) | | x | | x m | | | | |
| [14 - Stored results](#test-14) | | | | x | | | | |
| [15 - Local server](#test-15) | | | | x | x m | | | |
| [16 - Evaluation jobs](#test-16) | | | | | x | x | m | |
| [17 - App shell, languages and theme](#test-17) | | | | | | x | x m | |
| [18 - Projects](#test-18) | x | | | | x | x | x m | |
| [19 - Project page and notes](#test-19) | | | | | x | x | x m | |
| [20 - Test Project page](#test-20) | | | | | x | x | x m | |
| [21 - Test Run page](#test-21) | | | | x | x | | x m | |
| [22 - Results page and charts](#test-22) | | | | | | x | x m | |
| [23 - Test Suite and checks](#test-23) | | | | | | x | x m | |
| [24 - Variants](#test-24) | x | | | x | x | x | x m | |
| [25 - Tags](#test-25) | x | | | | x | x | x m | |
| [26 - Import of a package.json](#test-26) | x | | | | x | x | m | |
| [27 - Workflows and deployment](#test-27) | | | | | | | | x m |
| [28 - Website, reports and SBOM](#test-28) | | | | x | | | | x m |
| [29 - Visual tests of the pages](#test-29) | | | | | | | x | |

<a id="test-1"></a>

## 1 - Status, score and next steps

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Status ordering | tests/status.test.ts | `STATUS_ORDER`: green, blue, yellow, red, `none` last | Yes |
| Overall status roll-up (prio 1/2/3, prio 0 ignored, none) | tests/core-helpers.test.ts | `computeStatus` | Yes |
| Status with informative tolerance (0 default, up to N failures stay green) | tests/variants.test.ts | `computeStatus` | Yes |
| Status with optional tolerance: up to N optional failures stay green or blue, a mandatory failure stays red (ADR-008) | tests/variants.test.ts | `computeStatus` | Yes |
| Score: share of what green needs; 100 exactly for green, tolerated failures cost nothing, prio 0 ignored, stored with each run | tests/variants.test.ts, tests/storage.test.ts | `computeScore`, `summarize` | Yes |
| Buffer of a green or blue status: failures left per type, checked against `computeStatus`, tight at 0, none for other statuses | tests/status.test.ts | `statusBuffer` | Yes |
| Next steps of a yellow or red run: tasks for blue and green, tolerances of the run, grouped by complexity with the easiest first, none for other statuses | tests/improvement.test.ts | `improvementPlan` | Yes |
| Projects with the status Passed, Passed with Notes, Conditional and Failed show status, score and buffer | tests/visual/pages.spec.ts | `project-green`, `project-blue`, `project-yellow`, `project-red` | Yes |
| Buffer line on the project page and in the projects table | - | Manual test [1.1](#test-1-1) | No |
| Next Steps button and dialog on the project page | - | Manual test [1.2](#test-1-2) | No |

<a id="test-1-1"></a>

### 1.1 - Buffer below the status

- **Given** a project with the status "Passed" and one with the status "Failed"
- **When** the user opens the Projects page
- **Then** a small line below "Passed" says how many more checks may fail, for example "Buffer: 2 optional, 3 informative"
- **And** a project with the status "Conditional" or "Failed" has no such line
- **When** the user opens the page of the passed project
- **Then** the same line is shown below its status

<a id="test-1-2"></a>

### 1.2 - Next Steps of a project

- **Given** a project whose latest run is "Conditional" or "Failed"
- **When** the user opens the project page and clicks the "Next Steps" icon next to the score
- **Then** a dialog lists what is needed for the next better status, grouped by complexity with the easiest first
- **When** the user clicks a task
- **Then** the page of this check opens
- **And** a project with the status "Passed" has no "Next Steps" icon

<a id="test-2"></a>

## 2 - Rule engine and plugins

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Rule registry and plugin loading/validation | tests/core-helpers.test.ts | `RuleRegistry`, `loadPluginRules`, `assertRule` | Yes |
| Rule execution gating (enabled, platforms, disabledRules, missing config, precondition) | tests/engine.test.ts | `runRules` skip cases | Yes |
| Rule result shape and error handling (not determinable, unexpected, non-Error) | tests/engine.test.ts | `runRules` | Yes |
| Parallel rules: limit, result order, default of one, state events with skip reasons and errors | tests/engine.test.ts | `runRules` (`concurrency`, `onState`) | Yes |
| Progress per check: reported before each applicable rule (done of total), disabled rules skipped | tests/engine.test.ts, tests/evaluate-variants.test.ts | `runRules` (`onRule`), `runEvaluation` (`onProgress`) | Yes |
| Reason of a result: kept by the engine, stored, dropped by `default` overrides, translated or shown as text | tests/engine.test.ts, tests/storage.test.ts, tests/evaluate.test.ts, tests/ui-logic.test.ts, tests/i18n.test.ts | `runRules`, `toDetail`, `applyDefaults`, `hydrateResults`, `reasonText` | Yes |
| HTTP error semantics and number type check | tests/core-helpers.test.ts | `falseOn404`, `requireNumber` | Yes |
| Plugin rules from config-listed module paths; warning for config without implementation | tests/evaluate.test.ts | `runEvaluation`, `loadPluginRules` | Yes |

<a id="test-3"></a>

## 3 - Configuration files

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Reference config.json (49 rules) and repos.json validate | tests/validate.test.ts | `reference config` | Yes |
| Schema violations and unknown keys reported together | tests/validate.test.ts | `validateConfigData` | Yes |
| Plugin rules / `pluginRules` accepted by schema | tests/validate.test.ts | `validateConfigData` | Yes |
| repos.json cross-check of rule ids, owner patterns, GitLab sub groups | tests/validate.test.ts | `validateReposData` | Yes |
| JSON and YAML parsing | tests/validate.test.ts | `parseConfigText` | Yes |
| Schema: required repository type, valid `projectTypes` per rule, restricted rules of the reference config (release rules not for guidance, documentation for all; wiki not for guidance) | tests/validate.test.ts | `validateReposData`, `validateConfigData` | Yes |
| Rule ids in variants and repos.json must be own keys of `config.rules` (`constructor`, `toString`, `__proto__` are rejected) | tests/variants.test.ts, tests/validate.test.ts | `validateVariantData`, `validateReposData` | Yes |
| Complexity table in RULES.md matches config.json | tests/validate.test.ts | `reference config` | Yes |
| The config schema in RULES.md equals `config.schema.json` | tests/validate.test.ts | `reference config` | Yes |

<a id="test-4"></a>

## 4 - Project types

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Project types: known values, rule applies to all or only the listed types | tests/project-types.test.ts | `isProjectType`, `appliesToProjectType` | Yes |
| Rules are skipped by project type, priority unchanged; type stored with the project | tests/engine.test.ts, tests/evaluate.test.ts | `runRules`, `runEvaluation` | Yes |
| Three project types: license for components only, code rules also for tooling | tests/project-types.test.ts, tests/evaluate.test.ts, tests/validate.test.ts | `appliesToProjectType`, `runEvaluation`, reference config | Yes |
| Stored data with an unknown project type is loaded as untyped | tests/project-types.test.ts, tests/ui-logic.test.ts | `withKnownType`, `withKnownRuleTypes`, `loadIndex`, `loadProject`, `loadRules` | Yes |
| Type in dialog, project list and page, rule pages, check editor | - | Manual test [4.1](#test-4-1) | No |

<a id="test-4-1"></a>

### 4.1 - Project type on the screens

- **Given** the local server is running
- **When** the user clicks "Add Project" and enters only a valid repository URL
- **Then** "Add Project" in the dialog stays disabled until a project type is chosen
- **And** the type is shown in the projects table, on the project page and on the page of each check
- **When** the user selects a project with the type "Guidance" on the Test Project page
- **Then** checks that do not apply to this type say "Not applied to this project" and are not counted as selected

<a id="test-5"></a>

## 5 - Rules 1 to 19 and 40

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| All built-in rules registered, one per reference config entry | tests/rules-1-19.test.ts | `createBuiltInRegistry` | Yes |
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
| rule19 checks a URL that is both homepage and Pages site only once | tests/rules-1-19.test.ts | `rule19` | Yes |
| rule40 README has content: 10 characters, whitespace, no README, default | tests/rules-1-19.test.ts | `rule40` | Yes |

<a id="test-6"></a>

## 6 - Rules 20 to 39

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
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
| rule31 counts npm versions of the package (pre-releases excluded, larger count decides, 404 = none, other errors not determinable) | tests/rules-20-39.test.ts | `rule31` | Yes |
| rule30 OpenSSF Scorecard incl. onNoScore (reference config skips repos without a score) | tests/rules-20-39.test.ts | `rule30` | Yes |
| rule33 dependency freshness (semver ranges, limits, errors) | tests/rules-20-39.test.ts | `rule33` | Yes |
| rule34/rule35 community files with org defaults | tests/rules-20-39.test.ts | `rule34`, `rule35` | Yes |
| rule36 private vulnerability reporting: passes when enabled, GitHub only, informative for component and tooling | tests/rules-20-39.test.ts | `rule36` | Yes |

<a id="test-7"></a>

## 7 - Rules 41 to 49

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| rule41 license present: recognized license, license files, REUSE folder; rule45 organization, rule46 not a fork | tests/rules-41-49.test.ts | `rule41`, `rule45`, `rule46` | Yes |
| rule42 changelog: release notes of the newest release first, changelog files in the search paths | tests/rules-41-49.test.ts | `rule42` | Yes |
| rule43 npm package maintained: deprecation, age, 404 and errors, missing package | tests/rules-41-49.test.ts | `rule43` | Yes |
| rule44 bus factor: share of the top contributor, bots, no commits | tests/rules-41-49.test.ts | `rule44` | Yes |
| rule47 documentation: docs folders, homepage, Pages, acceptWebsite, long README for guidance projects | tests/rules-41-49.test.ts | `rule47` | Yes |
| rule48 npm license matches the repository license | tests/rules-41-49.test.ts | `rule48` | Yes |
| rule49 merged feature branches: 5 merged requests of people in 365 days by default, bots excluded unless `excludeBots: false`, `min` and `days` honored | tests/rules-41-49.test.ts | `rule49` | Yes |
| The npm registry document is loaded once for rule17, 43 and 48; a failed load is tried again | tests/rules-41-49.test.ts | `loadPackument` | Yes |

<a id="test-8"></a>

## 8 - GitHub and GitLab access

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Repo pre-check and provider factory | tests/providers.test.ts | `precheck`, `createProvider` | Yes |
| GitHub provider: project normalization/caching, lists, files, readme, pages, community, branch protection | tests/providers.test.ts | `GitHubProvider` | Yes |
| GitLab provider: project, license mapping, issue counts, files, README, health computation, protection | tests/providers.test.ts | `GitLabProvider` | Yes |
| Octokit client: token sent, errors mapped to HttpError, pagination and maxPages, GraphQL failures | tests/providers-ext.test.ts | `createGitHubApi` | Yes |
| HTTP client: retry on 429/rate limit, give-up limits, text bodies, errors | tests/providers.test.ts | `HttpClient` | Yes |
| Pagination via Link header and x-next-page, POST | tests/providers.test.ts | `HttpClient.getAll`, `request` | Yes |
| GitHub provider: CI, PR checks, alerts, GraphQL, search, commits | tests/providers-ext.test.ts | `GitHubProvider` | Yes |
| GitLab provider: CI, MR pipelines, boards, issue counts, GraphQL alerts, maintainers, responses | tests/providers-ext.test.ts | `GitLabProvider` | Yes |
| GitHub issue responses: team and bot issues skipped before the limit; active maintainers labelled CONTRIBUTOR count as team; owner-wide default file in the `.github` repo | tests/providers-ext.test.ts | `GitHubProvider.getIssueResponses`, `GitHubProvider.hasOwnerDefaultFile` | Yes |
| GitLab issue responses skip issues of members (Developer+) and bots before the limit; no owner-wide default files | tests/providers-ext.test.ts | `GitLabProvider.getIssueResponses`, `GitLabProvider.hasOwnerDefaultFile` | Yes |
| GitHub merged PR authors: since a date, newest first, bots marked, one shared GraphQL request | tests/providers-ext.test.ts | `GitHubProvider.listMergedChangeRequestAuthors` | Yes |
| GitLab merged MR authors: since a date, newest first, bots marked | tests/providers-ext.test.ts | `GitLabProvider.listMergedChangeRequestAuthors` | Yes |
| GitLab issue numbers come from one statistics request, also above 10,000 issues; an answer without numbers is not determinable | tests/providers.test.ts, tests/providers-ext.test.ts | `countIssuesSince`, `countOldIssues`, `countIssueClosure` | Yes |
| GitLab maintainers: one person counted once across merges and commits; different people and accounts stay apart | tests/providers-ext.test.ts | `getActiveMaintainers`, `distinctPeople` | Yes |
| GitHub Pages status: only `errored` is "not ready" (null/built/building continue to the HTTP check) | tests/providers.test.ts | `GitHubProvider.getPagesUrl` | Yes |
| GitHub wiki pages over git smart HTTP: 200 = pages, 401/404 = none, no request when the wiki is disabled, asked once; private repo or other status not determinable | tests/providers.test.ts | `GitHubProvider.hasWikiPages` | Yes |
| GitHub project boards: `null` entries in the board list are ignored; missing list is not determinable | tests/providers.test.ts | `GitHubProvider.countBoards` | Yes |
| Private vulnerability reporting setting: GitHub reads `enabled`, 403 and 404 count as not enabled, other errors propagate; GitLab returns false; one request | tests/providers-ext.test.ts, tests/apiCost.test.ts | `isPrivateVulnerabilityReportingEnabled`, `estimateRuleApiCost` | Yes |
| Contributor commits and release notes from both providers; contributors and Pages read once | tests/providers.test.ts, tests/memo.test.ts | `listContributors`, `listReleases`, `getPagesUrl` | Yes |
| Only the newest 300 releases are read; rule12 and rule31 are not determinable if older ones could decide | tests/providers.test.ts, tests/rules-1-19.test.ts, tests/rules-20-39.test.ts | `listReleases`, `releasesCapped`, `rule12`, `rule31` | Yes |
| README read once per provider (rule11 and rule40), counted once in the API cost | tests/providers.test.ts, tests/apiCost.test.ts | `getReadmeText`, `estimateApiCost` | Yes |
| Requests several rules share are sent once per repository; a failed one is tried again | tests/memo.test.ts | `createMemo`, `GitHubProvider`, `GitLabProvider` | Yes |
| An unreachable GitLab host is an HTTP 503 error; the run goes on and writes the index | tests/providers.test.ts, tests/evaluate.test.ts | `HttpClient`, `precheck`, `runEvaluation` | Yes |
| Rate-limit waiting by the throttling plugin against the real GitHub API | - | Manual test [8.1](#test-8-1) | No |

<a id="test-8-1"></a>

### 8.1 - Waiting at the GitHub rate limit

- **Given** a GitHub token whose request limit is almost used up
- **When** the user runs `npm run evaluate`
- **Then** the run waits and tries again when GitHub reports the limit, up to 3 times and at most 60 seconds each time
- **And** the run does not stop with an error at the first limit

<a id="test-9"></a>

## 9 - npm registry and websites

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Website reachability: redirects, HEAD/GET fallback, retries, private IPs | tests/web-npm.test.ts | `checkWebsite`, `isPrivateIp`, `normalizeUrl` | Yes |
| SSRF: public-unicast-only IP filter and connect-time DNS pinning | tests/web-npm.test.ts | `isPrivateIp`, `guardedLookup` | Yes |
| npm URL normalization and API readers | tests/web-npm.test.ts | `normalizeRepoUrl`, `npmDownloads`, `npmPackument` | Yes |
| npm version dates: only versions that still exist, `created`/`modified` dropped, pre-releases marked | tests/web-npm.test.ts | `npmPackument` | Yes |
| npm registry: latest version, license (text or object), publication time, deprecation | tests/web-npm.test.ts | `npmPackument` | Yes |

<a id="test-10"></a>

## 10 - Time limits

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Time limit of a request: headers and body, 204, abort, other errors, no query in the message | tests/timeout.test.ts | `withTimeout` | Yes |
| Time limit in GitHub (REST, pagination, GraphQL), GitLab and rule requests; rate-limit waits not counted; engine and pre-check messages | tests/timeout.test.ts | `createGitHubApi`, `HttpClient`, `createProvider`, `precheck`, `runRules` | Yes |
| An evaluation goes on when one project does not answer | tests/evaluate.test.ts | `runEvaluation` | Yes |
| `--timeout` option | tests/timeout.test.ts | `parseTimeout` | Yes |

<a id="test-11"></a>

## 11 - API cost

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| API cost estimates the typical number of requests; the reference config matches the measured average | tests/apiCost.test.ts | `estimateRuleApiCost`, `estimateApiCost` | Yes |
| API cost counts shared requests (branches, releases, community profile, README, alerts) once | tests/apiCost.test.ts | `estimateApiCost` | Yes |
| API cost: rule32 and rule49 share one merged PR author list | tests/apiCost.test.ts | `estimateApiCost` | Yes |
| API cost of rules 41 to 48; contributors, Pages and releases shared | tests/apiCost.test.ts | `estimateApiCost` | Yes |

<a id="test-12"></a>

## 12 - Tokens

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Token required per used host | tests/validate.test.ts | `requireTokens` | Yes |
| Needed tokens derived from repos.json; missing-token hint | tests/keychain.test.ts | `neededTokens`, `requireTokens` | Yes |
| Missing tokens are named per host; Keychain only for public hosts; `http` rejected in repos.json | tests/tokens.test.ts | `requireTokens`, `neededTokens`, `validateReposData` | Yes |
| Token variables per host: public hosts, custom hosts and ports, unique names, https only, no fallback | tests/tokens.test.ts | `tokenVariable`, `tokenFor` | Yes |
| A token never reaches another host: custom host, next-page link, redirect (real connections) | tests/tokens.test.ts | `createProvider`, `withOriginGuard`, `HttpClient` | Yes |
| Keychain read: service/account, not found, access denied, other platforms | tests/keychain.test.ts | `readKeychainToken` | Yes |
| Keychain store without secret in arguments, delete, status without reading secrets | tests/keychain.test.ts | `storeKeychainToken`, `deleteKeychainToken`, `keychainStatus` | Yes |
| Environment wins over Keychain; Keychain read only for missing tokens; source logged without value | tests/keychain.test.ts | `withKeychainTokens` | Yes |
| `npm run token` commands and usage errors | tests/keychain.test.ts | `runTokenCommand` | Yes |
| Real `security` returns "not found" (read-only smoke test, macOS only) | tests/keychain.test.ts | `securityRun` | Yes |
| Token loading from `.env` and `docs/GITHUB-TOKEN.md` steps | - | Manual test [12.1](#test-12-1) | No |
| Storing a token via the real hidden prompt and reading it back with the permission dialog | - | Manual test [12.2](#test-12-2) | No |

<a id="test-12-1"></a>

### 12.1 - Token from the .env file

- **Given** a new token, created with the steps in [GitHub token](GITHUB-TOKEN.md) and stored in `.env`
- **When** the user runs `npm run evaluate`
- **Then** the evaluation starts and reads the repositories
- **And** the token appears neither in the output nor in `data/`

<a id="test-12-2"></a>

### 12.2 - Token in the macOS Keychain

- **Given** a Mac, and no token in the environment or in `.env`
- **When** the user runs `npm run token -- set github` and enters a token
- **Then** the input is not visible
- **And** `npm run token -- status` says "stored in Keychain"
- **When** the user runs `npm run evaluate` and allows the access in the macOS dialog, if one appears
- **Then** the evaluation uses the stored token

<a id="test-13"></a>

## 13 - Evaluation run and command line

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Evaluation run writes index and project files, appends history | tests/evaluate.test.ts | `runEvaluation` | Yes |
| Unreachable project recorded once, other projects continue | tests/evaluate.test.ts | `runEvaluation` | Yes |
| Invalid config / missing tokens abort before any API call | tests/evaluate.test.ts | `runEvaluation` | Yes |
| repos.json `default` overrides and `disabledRules` | tests/evaluate.test.ts | `applyDefaults`, `runEvaluation` | Yes |
| History cap, project ids, result counts, CLI args | tests/evaluate.test.ts | `addHistory`, `projectId`, `countResults`, `parseArgs` | Yes |
| Evaluation with variants: default, one variant, `all`, only projects, ad hoc, progress, unknown ids, tokens only for evaluated projects | tests/evaluate-variants.test.ts | `runEvaluation` | Yes |
| Detailed evaluation events per project; no result line in the log then | tests/evaluate-variants.test.ts | `runEvaluation` (`onEvent`) | Yes |
| A rejected token stops the run before results are written; a run in which no project could be read fails | tests/evaluate.test.ts, tests/main.test.ts | `runEvaluation`, `main` | Yes |
| Command line entry: usage, configuration and unexpected errors, quiet summary, progress view | tests/main.test.ts | `main` (CLI) | Yes |
| A command runs when started from a path with spaces or through a link | tests/entry.test.ts | `isEntryPoint` | Yes |
| Unknown CLI options are rejected; months before a date end on the last day of a shorter month | tests/evaluate.test.ts, tests/rules-20-39.test.ts | `parseArgs`, `monthsBefore` | Yes |
| CLI options `--quiet`, `--parallel`, usage errors | tests/evaluate.test.ts | `parseArgs`, `parseParallel` | Yes |
| Progress view: counters, grouping, fitting the terminal, redraw, CI lines, summary, colors, control characters | tests/reporter.test.ts | `ruleCounter`, `renderProject`, `ProgressReporter`, `processTerminal` | Yes |
| CLI entry wiring of the progress view (timer, library warnings) | - | Manual test [13.1](#test-13-1) | No |

<a id="test-13-1"></a>

### 13.1 - Progress view in the terminal

- **Given** a valid token
- **When** the user runs `npm run evaluate` in a terminal
- **Then** the progress is updated in place at least every second, and library warnings do not break the view
- **When** the user runs it again with `npm run evaluate | cat`
- **Then** the progress is written line by line

<a id="test-14"></a>

## 14 - Stored results

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Run ids, summary/slim conversion, deterministic legacy conversion, failed counts per type | tests/storage.test.ts | `runIdFor`, `summarize`, `toDetail`, `legacyToNew`, `failedTypeCounts` | Yes |
| JSON formatting: valid JSON, small objects on one line, tricky strings | tests/storage.test.ts | `formatJson` | Yes |
| One file per run plus summary, small run files, retention, single delete, idempotent migration, project removal | tests/storage.test.ts | `addRun`, `deleteRun`, `migrateProject`, `readSummary`, `removeProject` | Yes |
| Evaluation keeps all runs by default and prunes with `retention.maxRunsPerProject`; schema validation of `retention` | tests/storage.test.ts | `runEvaluation`, `validateConfigData` | Yes |
| `variants.json` snapshot and index keeps projects not re-evaluated | tests/evaluate-variants.test.ts | `buildVariantsData`, `rebuildIndex` | Yes |
| A damaged result file is reported with its path, never read as missing; other read errors are passed on | tests/storage.test.ts | `readSummary`, `migrateProject` | Yes |
| An evaluation stops on a damaged result file before the first API call and changes nothing | tests/storage.test.ts, tests/main.test.ts | `runEvaluation`, `main` (CLI) | Yes |
| Atomic writes: parallel writers, no temp file left behind | tests/storage.test.ts | `writeFileAtomic` | Yes |

<a id="test-15"></a>

## 15 - Local server

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Server entry: loopback address, free port, port already taken | tests/main.test.ts | `main` (server) | Yes |
| Local server security: foreign Host/Origin, non-JSON bodies, malformed JSON, id validation | tests/server.test.ts | `createApp` (security middleware) | Yes |
| An `Origin` header that is not a URL (`null`, `file://`) is refused with 403 | tests/server.test.ts | `createApp` (security middleware) | Yes |
| Requests that are too large (413) or have an invalid address (400) are not reported as server errors | tests/server.test.ts | `createApp` (error handler) | Yes |
| Local server prepares an empty data folder: projects of `repos.json` as "not evaluated", rules; existing results stay | tests/server.test.ts | `createApp` | Yes |
| Local server refreshes `rules.json` at the start only if the config changed | tests/server.test.ts | `createApp` | Yes |
| Local server writes `variants.json` at the start only if its content changes | tests/server.test.ts | `createApp` | Yes |
| The local server writes `variants.json` in the same JSON format as the command line | tests/server.test.ts | `createApp` (variant routes), `writeJson` | Yes |
| Writes during an evaluation are rejected (409), notes stay editable, parallel writes are not lost | tests/server.test.ts | `createApp` | Yes |
| Writes run one after the other, also after a failure | tests/queue.test.ts | `createQueue` | Yes |
| The server names a damaged result file; its project can still be deleted | tests/server.test.ts | `createApp` | Yes |
| A damaged result file of another project stops a change before anything is written (projects, import, runs, tags, relabelled run) | tests/server.test.ts | `createApp` | Yes |
| Development server serves only files inside `data/`: no neighboring folder, no folder itself, invalid addresses are not found | tests/storage.test.ts | `servedFile` | Yes |
| `npm start` builds the app and starts the local server; options after `--` reach the server | - | Manual test [15.1](#test-15-1) | No |

<a id="test-15-1"></a>

### 15.1 - Start the local server

- **When** the user runs `npm start -- --port 5199`
- **Then** the app is built and the server prints its address with port 5199
- **And** `http://127.0.0.1:5199/api/capabilities` answers with `"write":true`
- **And** `http://127.0.0.1:5199/` shows the app with the label "Local server"

<a id="test-16"></a>

## 16 - Evaluation jobs

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Evaluate API: job progress and summary, variant run, ad hoc run, failure, busy, unknown job, fresh /data | tests/server.test.ts | `/api/evaluate`, `/api/jobs` | Yes |
| Evaluate API: project ids that are not a list are rejected and start no evaluation | tests/server.test.ts | `POST /api/evaluate` | Yes |
| Job label uses the variant name | tests/server.test.ts | `POST /api/evaluate` | Yes |
| The local server keeps only the latest ten jobs | tests/jobs.test.ts | `JobManager` | Yes |
| App state: flavor, toasts, job polling, resuming a running job | tests/ui-state.test.ts | `initFlavor`, `toast`, `startEvaluation`, `startEvaluationAndWait`, `resumeJob`, `dismissJob` | Yes |
| A job the restarted server does not know ends as failed instead of being polled forever | tests/ui-state.test.ts | `startEvaluationAndWait` | Yes |
| Server errors shown in the language of the user (`busy`) | tests/ui-api.test.ts | `setErrorTranslation`, `request` | Yes |
| Job strip shows the running check; sortable table headers in the projects table | - | Manual test [16.1](#test-16-1) | No |
| The message about a running evaluation appears translated in the app | - | Manual test [16.2](#test-16-2) | No |

<a id="test-16-1"></a>

### 16.1 - Running job and sorting of the projects table

- **Given** the local server is running and a project is being tested
- **When** the user looks at the strip below the navigation
- **Then** it names the project and the running check with its number, for example "(12/40)"
- **When** the user clicks the column header "Score" of the projects table twice
- **Then** the table is sorted by score, first the highest and then the lowest value on top
- **And** an arrow in the header shows the direction

<a id="test-16-2"></a>

### 16.2 - Message about a running evaluation

- **Given** the language is German and an evaluation is running
- **When** the user tries to delete a project
- **Then** a message in German says that an evaluation is running
- **And** the project is still there

<a id="test-17"></a>

## 17 - App shell, languages and theme

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Flavor detection (server JSON vs 404/HTML/network error) and API client errors | tests/ui-api.test.ts | `detectCapabilities`, `request` | Yes |
| Every wrapper of the local API sends the right method, path and body | tests/ui-api.test.ts | `api`, `request` | Yes |
| Locales (en, de, pt-BR) have identical keys and placeholders | tests/i18n.test.ts | `locales` | Yes |
| No rule type has the name of a project status ("Not Scored" instead of "Conditional") | tests/i18n.test.ts | `messages` | Yes |
| All rules translated; English texts match config/config.json | tests/i18n.test.ts | `locales` | Yes |
| Rule texts per rule id in three languages; a rule id without texts (removed or plugin rule) shows the stored text | tests/i18n.test.ts | `ruleText` | Yes |
| Every rule has a complexity and a task text in three languages; plugin rules show their title | tests/i18n.test.ts | `locales`, `ruleTask` | Yes |
| Locale detection (stored, browser languages, fallback) and rule text lookup | tests/i18n.test.ts | `detectLocale`, `ruleText` | Yes |
| Theme preference to Horizon theme name | tests/i18n.test.ts | `themeName` | Yes |
| Date formatting per locale | tests/ui-logic.test.ts | `formatDate` | Yes |
| Data loader caching and retry after failure | tests/ui-logic.test.ts | `loadJson` | Yes |
| UI loaders: new layout, legacy fallback, invalid run ids; hydrate slim results with rule titles | tests/ui-logic.test.ts | `loadProject`, `loadRun`, `hydrateResults` | Yes |
| Target route of a clicked table row | tests/ui-logic.test.ts | `rowTarget` | Yes |
| Project tabs: restored from the session, opened, closed, without storage | tests/ui-open-tabs.test.ts | `openProject`, `closeProject`, `refreshName` | Yes |
| Project and tag tabs share one order: a new tab is always appended at the end (ADR-008) | tests/ui-open-tabs.test.ts, tests/ui-logic.test.ts | `openTag`, `closeTag`, `openTabIn`, `closeTabIn` | Yes |
| The app starts: header, tabs, fonts and icons; also in dark theme, in German and as read-only app | tests/visual/pages.spec.ts | `projects`, `projects-dark`, `projects-german`, `projects-read-only` | Yes |
| App shell: brand, flavor chip, five tabs, job strip, toasts | - | Manual test [17.1](#test-17-1) | No |
| Project / Evaluation / Rules / Rule pages render and navigate | - | Manual test [17.2](#test-17-2) | No |
| A click or Enter on a table row opens its detail page; buttons and links in the row keep their own target | - | Manual test [17.3](#test-17-3) | No |
| Theme and language switcher, persistence, `lang` attribute | - | Manual test [17.4](#test-17-4) | No |
| German UI: dialogs, buttons and selects work (UI5 language set before components load); verified with real mouse input in headless Chrome | - | Manual test [17.5](#test-17-5) | No |
| Keyboard navigation, focus handling, skip link, screen reader labels | - | Manual test [17.6](#test-17-6) | No |
| Dark theme and 400px layouts of all screens: no console errors, no horizontal overflow | - | Manual test [17.7](#test-17-7) | No |
| Read-only flavor shows all screens without write controls (static preview) | - | Manual test [17.8](#test-17-8) | No |

<a id="test-17-1"></a>

### 17.1 - App shell

- **When** the user opens the app
- **Then** the header shows the name of the app and the label "Local server" or "Read-only"
- **And** there are five tabs: Projects, Results, Test Suite, Variants and Tags
- **When** the user starts a test and it ends
- **Then** the strip below the navigation shows the progress and then the result with the link "Show Results"
- **When** the user saves notes of a project
- **Then** a short message confirms it and disappears by itself

<a id="test-17-2"></a>

### 17.2 - Navigation between the pages

- **When** the user opens each tab, then a project, one of its runs and a check
- **Then** every page shows its content, and the browser console shows no error
- **And** the opened project gets its own tab
- **When** the user uses "Back" of the browser
- **Then** the previous page is shown again
- **When** the user closes the tab of the project that is shown
- **Then** the Projects page opens

<a id="test-17-3"></a>

### 17.3 - Open a table row

- **When** the user clicks an empty place in a row of the projects table
- **Then** the project page opens
- **When** the user goes back, moves the keyboard focus to a whole row (arrow keys in the table, left until the row is marked) and presses Enter
- **Then** the project page opens
- **When** the user goes back and clicks "Test" in the row
- **Then** the Test Project page opens, not the project page

<a id="test-17-4"></a>

### 17.4 - Language and theme

- **When** the user chooses "Deutsch", then "Português (Brasil)" as language
- **Then** all texts change at once, and the `lang` attribute of the page changes too
- **When** the user chooses the theme "Dark", then "Light"
- **Then** the colors change at once
- **When** the user reloads the page
- **Then** language and theme are kept
- **When** the user chooses the theme "System" and switches the operating system between light and dark
- **Then** the app follows the system

<a id="test-17-5"></a>

### 17.5 - German user interface

- **Given** the language is German and the page was reloaded
- **When** the user opens the dialog to add a project, chooses a project type and closes the dialog with the mouse
- **Then** the dialog, the buttons and the selection work, and all their texts are German

<a id="test-17-6"></a>

### 17.6 - Keyboard and screen reader

- **When** the user opens the app and presses Shift+Tab until the start of the page is reached
- **Then** the link "Skip to content" appears, and Enter moves the focus to the content
- **When** the user goes through a page with the Tab key
- **Then** every button, link and field can be reached, and the focus is always visible
- **When** the user opens and closes a dialog with the keyboard
- **Then** the focus moves into the dialog and then back to the page
- **And** a screen reader says a name for every button that only has an icon

<a id="test-17-7"></a>

### 17.7 - Dark theme and small screens

- **Given** the theme is "Dark" and the window is 400 px wide
- **When** the user opens every page
- **Then** all texts are readable
- **And** the page itself does not scroll sideways
- **And** the browser console shows no error

<a id="test-17-8"></a>

### 17.8 - Read-only version

- **Given** the local server is stopped, and the app was started with `npm run build` and `npm run preview`
- **When** the user opens every page
- **Then** the header shows "Read-only" and the published results are visible
- **And** there are no buttons to add, edit, delete, test or import
- **When** the user opens the address of the Test Project page (`#/test`)
- **Then** the page says that tests need the local server

<a id="test-18"></a>

## 18 - Projects

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Repository URL parsing and rejection reasons (GitHub, GitLab, sub groups, unsupported) | tests/variants.test.ts | `parseRepoUrl` | Yes |
| Projects API: add (A3), validation errors (A4), duplicate, edit, URL locked, delete with variant unlink, empty list (A5) | tests/server.test.ts | `/api/projects` | Yes |
| API refuses custom, look-alike and plain-HTTP hosts so the token cannot leak | tests/server.test.ts | `POST /api/projects` | Yes |
| Projects API: type required, stored and changeable | tests/server.test.ts | `POST /api/projects`, `PUT /api/projects/:id` | Yes |
| Projects API: the URL of a project in a GitLab sub group is recognized when editing | tests/server.test.ts | `PUT /api/projects/:id` | Yes |
| Adding or importing a project keeps the runs of existing result files; a damaged summary stops it before anything is written; after a deletion in the app it starts without runs | tests/server.test.ts | `POST /api/projects`, `POST /api/import` | Yes |
| Project table sorting: default newest first, per column, first direction and toggle, input unchanged | tests/ui-logic.test.ts | `sortProjects`, `nextProjectSort` | Yes |
| Project table filter by type; rules that apply to a type | tests/ui-logic.test.ts | `filterProjects`, `rulesForType` | Yes |
| Status donut as a filter: several statuses at once, combined with the search; segment shapes | tests/ui-logic.test.ts | `toggled`, `filterProjects`, `donutArc` | Yes |
| Projects of the card Score by Project: latest, top, average and worst 10 | tests/ui-logic.test.ts | `selectScores` | Yes |
| Test All of a list (Projects page, tag page): one job per variant, stops at a failed job | tests/ui-state.test.ts | `testProjects` | Yes |
| Projects page opens: legend, cards and table | tests/visual/pages.spec.ts | `projects` | Yes |
| Projects page (A1-A5): cards, table, add dialog with live parsing, validation and duplicate errors, empty state | - | Manual test [18.1](#test-18-1) | No |
| Projects page: overview cards, filter, navigation | - | Manual test [18.2](#test-18-2) | No |

<a id="test-18-1"></a>

### 18.1 - Add a project

- **Given** the local server is running
- **When** the user clicks "Add Project", chooses a project type and enters `https://github.com/owner/repository`
- **Then** the dialog shows the recognized platform and path
- **When** the user enters a URL of another website, then one without a repository
- **Then** the dialog explains each error, and "Add Project" is disabled
- **When** the user enters the URL of a project that is already in the list and clicks "Add Project"
- **Then** the dialog stays open and says under which name it exists
- **When** the user adds a new project
- **Then** the project is in the table with "Not tested yet"
- **When** the list of projects is empty
- **Then** the page says "No projects yet" and offers "Add Project"

<a id="test-18-2"></a>

### 18.2 - Filter the projects

- **Given** projects with different statuses
- **When** the user clicks a status in the chart "Evaluation Status"
- **Then** the table and the other two cards show only projects with this status
- **When** the user clicks "Reset Filter", enters a text in the search field and chooses a project type
- **Then** the table shows only the matching projects, and the number in its title changes
- **When** the user clicks a bar in "Most Frequent Failures"
- **Then** the page of this check opens

<a id="test-19"></a>

## 19 - Project page and notes

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Change since previous run, failure counts, rule id ordering (UI logic) | tests/ui-logic.test.ts | `changeOf`, `failureCounts`, `compareRuleIds` | Yes |
| Failed checks per type and score delta between runs | tests/ui-logic.test.ts | `failedByType`, `scoreDelta` | Yes |
| Safe Markdown rendering of notes (headings, lists, code, links, XSS cases) | tests/markdown.test.ts | `renderMarkdown`, `escapeHtml` | Yes |
| Notes: Unicode line separators are line breaks and do not stop the rendering; link addresses are not formatted | tests/markdown.test.ts | `renderMarkdown` | Yes |
| Notes API: save as .md, serve via /data, empty removes, invalid/too long/unknown project/bad id, deleted with project | tests/server.test.ts | `PUT /api/projects/:id/notes` | Yes |
| Notes API: the maximum length also works with characters that need several bytes | tests/server.test.ts | `PUT /api/projects/:id/notes` | Yes |
| Project page opens: header, repository, notes, score trend and history | tests/visual/pages.spec.ts | `project-green` | Yes |
| Project page (B1-B7): header facts, repository, trend, history with variant and M/O/I, linked variants, edit/delete dialogs, busy strip | - | Manual test [19.1](#test-19-1) | No |
| Project page: switching projects keeps unsaved notes with their project and never mixes data of two projects | - | Manual test [19.2](#test-19-2) | No |

<a id="test-19-1"></a>

### 19.1 - Project page

- **Given** the local server is running, and a project with at least two runs that is linked to a variant
- **When** the user opens the project page
- **Then** it shows status, score, last test, number of runs, repository, score trend, test history, linked variants and latest results
- **And** the history shows for each run the variant and the failed checks per type
- **When** the user edits the name of the project
- **Then** the new name is shown, and the URL cannot be changed
- **When** the user starts a test of this project
- **Then** the page says that the repository is being tested, and "Test" is disabled
- **When** the test has ended and the user deletes the project and confirms
- **Then** the project and its runs are gone

<a id="test-19-2"></a>

### 19.2 - Unsaved notes when switching projects

- **Given** the local server is running and two projects are open in tabs
- **When** the user edits the notes of the first project and opens the second one without saving
- **Then** the second project shows only its own data and notes
- **When** the user goes back to the first project
- **Then** the unsaved text is still there

<a id="test-20"></a>

## 20 - Test Project page

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Deep copy of reactive data for editors | tests/ui-logic.test.ts | `clone` | Yes |
| Order-independent config comparison for the "Adjusted" tag | tests/ui-logic.test.ts | `stableStringify` | Yes |
| Variants and ad hoc API accept and validate `optionalTolerance` (range, type); ad hoc runs store it | tests/server.test.ts | `/api/variants`, `/api/evaluate` | Yes |
| Test Project page opens with a project: variant, checks and actions | tests/visual/pages.spec.ts | `test-project` | Yes |
| Test Project (C1-C8): project select/URL, variant select, check editor with parameters, scoring, save/update variant, run | - | Manual test [20.1](#test-20-1) | No |
| Scoring editor with optional and informative tolerance on Test Project, Variant and Test Run pages | - | Manual test [20.2](#test-20-2) | No |
| Test Project page: unsaved check settings stay when an evaluation ends | - | Manual test [20.3](#test-20-3) | No |

<a id="test-20-1"></a>

### 20.1 - Run a test

- **Given** the local server is running with a valid token
- **When** the user opens the Test Project page, chooses a project and a variant and clicks "Run Test"
- **Then** the test runs, and afterwards the new run is shown
- **When** the user opens the page again, chooses the project, removes a check and changes a parameter of another one
- **Then** the state is "Modified, runs as ad hoc selection", and the changed check has the tag "Adjusted"
- **When** the user clicks "Save as Variant" and enters a name
- **Then** the variant is saved and linked to the project
- **When** the user changes another check and clicks "Update Variant"
- **Then** the variant is changed
- **When** the user chooses "Enter Repository URL", enters a new repository with its type and runs the test
- **Then** the project is added to the list and tested

<a id="test-20-2"></a>

### 20.2 - Number of allowed failures

- **Given** the local server is running
- **When** the user changes both numbers below "Scoring" on the Test Project page
- **Then** the explanation of each status shows the new numbers
- **When** the user saves the settings as a variant and opens the variant
- **Then** the same numbers are shown
- **When** the user runs a test with this variant and opens the run
- **Then** the run shows the same optional and informative tolerance

<a id="test-20-3"></a>

### 20.3 - Unsaved check settings when a job ends

- **Given** an evaluation that was started on the Projects page is running, and the user changes checks on the Test Project page without saving
- **When** the evaluation ends, with or without an error
- **Then** the changed checks and numbers are still there

<a id="test-21"></a>

## 21 - Test Run page

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Ad hoc run settings are stored with the run; saving them as a variant relabels the run | tests/evaluate-variants.test.ts, tests/server.test.ts | `runEvaluation` (ad hoc settings), `POST /api/variants` with `relabelRun` | Yes |
| Delete-run API (index updated, 404, bad ids) and project folder removal | tests/server.test.ts | `DELETE /api/projects/:id/runs/:runId` | Yes |
| Test Run page opens: figures and results per type | tests/visual/pages.spec.ts | `run` | Yes |
| Test Run page (E1-E4): facts with score delta and variant, KPI tiles per type, condition column, Run Again, Save as Variant | - | Manual test [21.1](#test-21-1) | No |
| Project, Run (Previous/Next by run id, Delete Run), Results, Check pages on new and legacy data | - | Manual test [21.2](#test-21-2) | No |
| Test Run page: results always belong to the run in the header, also when switching quickly | - | Manual test [21.3](#test-21-3) | No |

<a id="test-21-1"></a>

### 21.1 - Test Run page

- **Given** the local server is running, and an ad hoc run of a project with an earlier run
- **When** the user opens the run
- **Then** it shows status, score with the difference to the previous run, variant and both tolerances
- **And** there is one tile per type with passed and failed checks, and the table shows the condition of each check
- **When** the user clicks "Save as Variant" and enters a name
- **Then** the variant is saved, and the run shows its name
- **When** the user clicks "Run Again"
- **Then** the test runs with the same settings, and the new run is shown

<a id="test-21-2"></a>

### 21.2 - Previous, next and deleted runs

- **Given** the local server is running, and a project with at least three runs
- **When** the user opens the newest run
- **Then** "Next Run" is disabled
- **When** the user clicks "Previous Run" twice and "Next Run" once
- **Then** the date, the results and the number of the run change each time
- **When** the user deletes the run and confirms
- **Then** the project page opens without this run, and the other runs are still there
- **And** a project that is stored in the old format (one file per project) shows the same pages

<a id="test-21-3"></a>

### 21.3 - Switch quickly between runs

- **Given** a project with several runs, and a slow network set in the browser tools
- **When** the user clicks "Previous Run" several times without waiting
- **Then** the results in the table belong to the run in the title

<a id="test-22"></a>

## 22 - Results page and charts

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Results helpers: flatten runs, period ranges, run filters (period/variant/project), time ticks, failures per check | tests/ui-logic.test.ts | `flattenRuns`, `periodRange`, `filterRuns`, `timeTicks`, `failuresInRuns` | Yes |
| Project filter of the results: all selected equals no filter, unknown ids are dropped | tests/ui-logic.test.ts | `appliedSelection` | Yes |
| Most frequent failures leave out rules that are not scored | tests/ui-logic.test.ts | `failureCounts` | Yes |
| Newest run per variant, dashboard key figures, API cost of the next test | tests/ui-logic.test.ts | `lastRunOfVariant`, `runKpis`, `nextRunApiCost`, `knownVariantIds` | Yes |
| Results page opens: filters, key figures and charts | tests/visual/pages.spec.ts | `results` | Yes |
| Results dashboard (D1-D6): filters, KPIs, timeline, trend, donut, failed checks, runs table, empty state | - | Manual test [22.1](#test-22-1) | No |
| Charts (donut, bars, trend) render marks and tooltips | - | Manual test [22.2](#test-22-2) | No |

<a id="test-22-1"></a>

### 22.1 - Results page

- **Given** several projects with runs in different months
- **When** the user changes the period, the variant and the projects
- **Then** the key figures, the charts and the table show only the matching runs
- **When** the user chooses a period without runs
- **Then** the page says "No matching runs"
- **When** the user clicks a row of the table
- **Then** the page of this run opens

<a id="test-22-2"></a>

### 22.2 - Charts

- **Given** projects with several runs
- **When** the user opens the Projects page, a project page and the Results page
- **Then** the ring chart, the bars, the run history and the score trend are drawn with the colors of the statuses
- **When** the user keeps the mouse on a point or a bar
- **Then** a tooltip shows its value
- **When** the user clicks a point of the score trend
- **Then** this run opens

<a id="test-23"></a>

## 23 - Test Suite and checks

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Checks found by rule number (exactly this rule), name, description or threshold | tests/ui-logic.test.ts | `searchRules` | Yes |
| Checks per project type on the Test Suite: all without a type, checks without project types in every type, enabled checks counted per priority | tests/ui-logic.test.ts | `rulesOfType`, `prioCounts` | Yes |
| Test Suite and a check page open | tests/visual/pages.spec.ts | `test-suite`, `check` | Yes |
| Test Suite and Check pages (F1-F4): tabs All and per project type as a filter, number of checks per type with effect in the tab panel (following the tab), search, type filter, check detail with effect and latest results | - | Manual test [23.1](#test-23-1) | No |

<a id="test-23-1"></a>

### 23.1 - Test Suite and check pages

- **When** the user opens the Test Suite page
- **Then** there is a tab "All" and one for each project type
- **When** the user changes the tab
- **Then** the table and the number of checks per type show only the checks of this project type
- **When** the user searches for `5`
- **Then** only check 5 is shown
- **When** the user clears the search and chooses "Mandatory"
- **Then** only mandatory checks are shown
- **When** the user opens a check
- **Then** it shows the description, the effect on the status, the thresholds and the latest results of the projects

<a id="test-24"></a>

## 24 - Variants

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Built-in variant and instance URLs have one definition | tests/variants.test.ts | `builtinVariantInfo`, `ruleSettings`, `webUrl` | Yes |
| Built-in variant takes its tolerances from `config.scoring` (missing = 0); the default run stores them | tests/variants.test.ts, tests/evaluate-variants.test.ts | `builtinVariantInfo`, `runEvaluation` | Yes |
| Variant merge, type counts, diff to base, id slug | tests/variants.test.ts | `mergeVariant`, `countByType`, `diffVariant`, `slugifyVariantName` | Yes |
| Variant file validation (defaults, ids, unknown rules/keys, tolerance range) | tests/variants.test.ts | `validateVariantData` | Yes |
| Variant and ad hoc thresholds must match the config schema; the example variant (`tests/fixtures/variants`) and all committed variant files are valid, no variant at all is fine | tests/variants.test.ts, tests/server.test.ts | `loadVariants`, `validateVariantData`, `validateAdHoc`, `createApp` | Yes |
| Reserved variant ids (`all`, `adhoc`, `new`, `default`): a new variant gets another id, a variant file is rejected | tests/server.test.ts, tests/variants.test.ts | `POST /api/variants`, `loadVariants` | Yes |
| Variant files: save, load, list, delete, invalid file | tests/evaluate-variants.test.ts | `saveVariant`, `loadVariants`, `deleteVariant` | Yes |
| Variants stored as YAML: saving replaces the file with JSON, deleting removes it, a file that cannot be removed is an error; the API changes, links and deletes them | tests/evaluate-variants.test.ts, tests/server.test.ts | `saveVariant`, `deleteVariant`, `/api/variants` | Yes |
| Variants API: create with unique ids, update, link/unlink, delete, validation, variants.json refresh | tests/server.test.ts | `/api/variants` | Yes |
| Description of a variant: sent empty it is removed, not sent it is kept | tests/server.test.ts | `PUT /api/variants/:id` | Yes |
| Fallback to the built-in variant when variants.json is missing | tests/ui-logic.test.ts | `loadVariantsData` | Yes |
| Variants list and a variant open | tests/visual/pages.spec.ts | `variants`, `variant` | Yes |
| Variants list and editor (G1-G7): counts, tolerance, linked projects with link/unlink, unsaved footer, new, duplicate, delete, run for linked projects | - | Manual test [24.1](#test-24-1) | No |
| Removing the description on the Variant page | - | Manual test [24.2](#test-24-2) | No |

<a id="test-24-1"></a>

### 24.1 - Edit variants

- **Given** the local server is running with a valid token
- **When** the user clicks "Create Variant", enters a name, changes checks and saves
- **Then** the variant is in the list with the number of its checks and its tolerances
- **When** the user opens the variant and changes a check
- **Then** a bar says "Unsaved changes", and "Discard" takes the change back
- **When** the user links a project and clicks "Run for Linked Projects"
- **Then** this project is tested with the variant
- **When** the user unlinks the project
- **Then** it is no longer in the list, and "Run for Linked Projects" is disabled
- **When** the user duplicates the variant and deletes the copy
- **Then** the original is still there
- **And** the built-in variant cannot be changed

<a id="test-24-2"></a>

### 24.2 - Remove the description of a variant

- **Given** the local server is running, and a variant with a description
- **When** the user deletes the text of the description and saves
- **Then** the description is empty, also after the page is reloaded

<a id="test-25"></a>

## 25 - Tags

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Tag syntax, cleaning of user input, case-insensitive comparison and existing spelling (ADR-008) | tests/tags.test.ts | `isTag`, `normalizeTags`, `sameTag`, `canonicalTag`, `hasTag` | Yes |
| Overall status of a tag: worst tested status wins, untested projects ignored, `none` only if none tested; per-tag summary sorted by name | tests/tags.test.ts | `aggregateStatus`, `countStatuses`, `summarizeTags`, `allTags` | Yes |
| repos.json accepts valid tags and rejects invalid, duplicate and too many tags | tests/tags.test.ts | `validateReposData` | Yes |
| Tags API: tags of a new or edited project (existing spelling, cleared, kept), invalid lists, add to several projects, remove from one, delete everywhere, bad ids, too many tags, rejected during an evaluation, kept in index.json after a run | tests/server.test.ts | `createApp` | Yes |
| Projects filtered by tag and found by tag text | tests/ui-logic.test.ts | `filterProjects` | Yes |
| Tag API wrappers encode the tag in the path | tests/ui-api.test.ts | `api.tagProjects`, `api.untagProject`, `api.deleteTag` | Yes |
| Tags overview and a tag page open | tests/visual/pages.spec.ts | `tags`, `tag` | Yes |
| Tags overview, tag page, tag tabs, tag filter and tag editing in the project dialog | - | Manual test [25.1](#test-25-1) | No |

<a id="test-25-1"></a>

### 25.1 - Work with tags

- **Given** the local server is running
- **When** the user clicks "New Tag" on the Tags page, enters a name and chooses two projects
- **Then** the page of the tag opens with both projects and their overall status, which is the worst status of the tested projects
- **And** the tag has its own tab
- **When** the user removes one project from the tag
- **Then** the project is no longer in the list of this tag
- **When** the user edits a project and adds a second tag
- **Then** both tags are shown on the project page, and the projects table can be filtered by each of them
- **When** the user deletes the tag and confirms
- **Then** the tag is gone, and the projects are still there

<a id="test-26"></a>

## 26 - Import of a package.json

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| package.json: four dependency fields read once with the first kind, errors for invalid JSON, no object, no or too many dependencies (ADR-007) | tests/package-json.test.ts | `parsePackageJson` | Yes |
| Dependency specs: registry, npm alias, Git forms, local paths, tarballs; repository references in all common forms; tag from the package name; project type per dependency type | tests/package-json.test.ts | `classifySpec`, `repoFromReference`, `tagFromPackageName`, `defaultProjectType` | Yes |
| Packages of one repository become one project with the registry package named like the repository; an `npm:` alias gives the real package, a Git-only repository none | tests/package-json.test.ts | `groupByRepository`, `resolveDependency` | Yes |
| Resolution through the npm registry: scoped names and aliases, Git specs without registry, every reason a dependency cannot be imported; request check; limited parallel calls | tests/package-json.test.ts | `resolveDependency`, `dependencyList`, `mapLimited` | Yes |
| Import API: resolve with monorepo grouping and existing projects; one write with type, npm package and tags; existing projects only tagged; invalid URL, type or owner and too many tags skipped; no tags; bad requests; rejected during an evaluation | tests/server.test.ts | `createApp` | Yes |
| Wizard selection per dependency type (all, some, none) and tag choice without duplicates | tests/ui-logic.test.ts | `kindSelection`, `selectKind`, `importTags` | Yes |
| Import wizard steps, file upload, selection table, tag step and review | - | Manual test [26.1](#test-26-1) | No |

<a id="test-26-1"></a>

### 26.1 - Import dependencies as projects

- **Given** the local server is running, and a `package.json` with dependencies and dev dependencies
- **When** the user clicks "Import package.json" and chooses the file
- **Then** the dialog shows the number of packages it found
- **When** the user clicks "Next"
- **Then** the projects are listed, only the dependencies used in production are selected, and packages that cannot be imported have a reason
- **When** the user enters a tag in the next step
- **Then** the last step shows the number of new projects, existing projects and packages left out
- **When** the user clicks "Import"
- **Then** the new projects are in the projects table with the tag and "Not tested yet"
- **When** the user chooses a file that is not valid JSON
- **Then** the dialog explains the error

<a id="test-27"></a>

## 27 - Workflows and deployment

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Whole-project verification: `npm run lint`, `npm run test:coverage` (>= 70%), `npm run build` | - | CI workflow `ci.yml` | Yes |
| Deployment depends on the checks and builds exactly the checked commit | tests/workflows.test.ts | `deploy.yml`, `ci.yml` | Yes |
| Triggers: every push to main deploys without path filter, other branches are checked on push, pull requests only from forks, only the deployment publishes | tests/workflows.test.ts | `deploy.yml`, `ci.yml`, `evaluate.yml` | Yes |
| Deployment publishes the assembled website, and only the job without npm code may publish; dead links in the documentation fail the checks | tests/workflows.test.ts | `deploy.yml`, `ci.yml` | Yes |
| The result commit of the evaluation is rebased onto the current branch before the push | tests/workflows.test.ts | `evaluate.yml` | Yes |
| Only the checkout of the commit job gets the deploy key, from its own environment, and a push with it does not deploy twice | tests/workflows.test.ts | `evaluate.yml` | Yes |
| The evaluation runs with a read-only token and no stored credentials; only the commit job writes, runs no npm code, accepts only JSON/Markdown result files and is followed by the deployment | tests/workflows.test.ts | `evaluate.yml` | Yes |
| External GitHub Actions are pinned to a commit | tests/workflows.test.ts | `ci.yml`, `deploy.yml`, `evaluate.yml` | Yes |
| Issue template "Add a project": requires the values that `repos.json` requires, tags optional, types and platforms as in the schema | tests/issue-templates.test.ts | `add-project.yml` | Yes |
| GitHub Actions workflows (ci, evaluate, deploy) run end to end | - | Manual test [27.1](#test-27-1) | No |
| The workflows run on GitHub, and a failing test blocks the deployment | - | Manual test [27.2](#test-27-2) | No |
| `timeout-minutes` of the workflows | - | Manual test [27.3](#test-27-3) | No |

<a id="test-27-1"></a>

### 27.1 - Workflows on GitHub

- **When** a commit is pushed to a branch other than `main`
- **Then** the workflow `ci.yml` runs and is green
- **When** the pull request is merged into `main`
- **Then** the workflow `deploy.yml` runs the checks and publishes the website
- **When** the workflow `evaluate.yml` is started by hand
- **Then** it commits new results to `data/`, and the published app shows them

<a id="test-27-2"></a>

### 27.2 - A failing test blocks the deployment

- **Given** a copy (fork) of the repository with GitHub Pages turned on, so that the real website is not affected
- **When** a commit with a failing test is pushed to `main` of the copy
- **Then** `deploy.yml` fails in the checks
- **And** the jobs `build` and `deploy` do not run, and the website does not change

<a id="test-27-3"></a>

### 27.3 - Time limit of the workflows

- **Given** a copy (fork) of the repository with a step that waits longer than `timeout-minutes` of its job
- **When** the workflow runs
- **Then** GitHub stops the job when the time is over

<a id="test-28"></a>

## 28 - Website, reports and SBOM

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Website: parts copied to root, `app/` and `reports/`, missing part rejected, old files removed; SBOM reports written; old reports removed but Allure history kept | tests/site.test.ts | `assembleSite`, `writeSbomReports`, `cleanReports` | Yes |
| The browser of the visual tests starts in a container with Podman or Docker, sees no project files and is only open on this computer and has a secret address; its image fits the Playwright version; one screenshot per test | tests/visual-setup.test.ts | `browserArgs`, `runBrowser` | Yes |
| The app is built before the visual tests if there is no build or the source is newer | tests/visual-setup.test.ts | `buildIsOutdated` | Yes |
| The Allure report contains the unit tests and the visual tests | tests/workflows.test.ts | `collects the unit tests and the visual tests before it builds the Allure report` | Yes |
| Google Analytics removed from the Allure report, error if a reference is left | tests/site.test.ts | `stripAnalytics` | Yes |
| SBOM report: license assessment (OSI, copyleft, OR/AND), banner, escaping, only web links | tests/site.test.ts | `classifyLicense`, `renderSbomReport` | Yes |
| SBOM production packages from the lockfile: nested versions, aliases, required and optional peers, optional packages, missing entries | tests/sbom.test.ts | `productionPackages` | Yes |
| SBOM production filtering for CycloneDX and SPDX, incomplete SBOM rejected | tests/sbom.test.ts | `filterCycloneDx`, `filterSpdx` | Yes |
| SBOM files for both scopes and formats, npm call, scope argument | tests/sbom.test.ts | `generateSboms`, `runNpm`, `parseScopes` | Yes |
| SBOM entries repeated by npm 10 are removed | tests/sbom.test.ts | `dedupeCycloneDx`, `dedupeSpdx` | Yes |
| Clean removes all generated artifacts and nothing else (results, tokens, dependencies, link targets stay) | tests/clean.test.ts | `clean`, `GENERATED_PATHS` | Yes |
| Homepage, quickstart and quality reports (en, de, pt-BR) | - | Manual test [28.1](#test-28-1) | No |
| CI uploads the SBOM artifact | - | Manual test [28.2](#test-28-2) | No |

<a id="test-28-1"></a>

### 28.1 - Pages of the website

- **Given** the website was started with `npm run docs:dev`
- **When** the user opens the homepage, the quickstart and the quality reports in English, German and Portuguese
- **Then** the three versions have the same content, and no text is in the wrong language
- **And** the links between the pages work (the app and the reports are only part of the published website)

<a id="test-28-2"></a>

### 28.2 - SBOM of a CI run

- **Given** a finished run of `ci.yml` on GitHub
- **When** the user opens the run
- **Then** it has a file `sbom` to download, with the SBOMs for production and development

<a id="test-29"></a>

## 29 - Visual tests of the pages

They find a broken page early: open it, compare one screenshot, done. They click nothing and do not replace the manual tests. All tests are in `tests/visual/pages.spec.ts` and have the same steps:

- **Given** the built app with the test data of the visual tests
- **When** the page is opened
- **Then** its main text is visible
- **And** there is no error in the browser and no unexpected request
- **And** the page looks exactly like the screenshot in `tests/visual/screenshots/`

| Functional area | Test file | Methods / cases | Implemented |
| --- | --- | --- | --- |
| Projects page with four projects, one per status | tests/visual/pages.spec.ts | `projects` | Yes |
| Projects page without the buttons of the local server | tests/visual/pages.spec.ts | `projects-read-only` | Yes |
| Projects page in dark theme | tests/visual/pages.spec.ts | `projects-dark` | Yes |
| Projects page in German | tests/visual/pages.spec.ts | `projects-german` | Yes |
| Project page with the status Passed | tests/visual/pages.spec.ts | `project-green` | Yes |
| Project page with the status Passed with Notes | tests/visual/pages.spec.ts | `project-blue` | Yes |
| Project page with the status Conditional | tests/visual/pages.spec.ts | `project-yellow` | Yes |
| Project page with the status Failed | tests/visual/pages.spec.ts | `project-red` | Yes |
| Newest test run of the project with the status Conditional | tests/visual/pages.spec.ts | `run` | Yes |
| Test Project page with a selected project | tests/visual/pages.spec.ts | `test-project` | Yes |
| Results page for the last 90 days | tests/visual/pages.spec.ts | `results` | Yes |
| Test Suite page | tests/visual/pages.spec.ts | `test-suite` | Yes |
| Page of the check License | tests/visual/pages.spec.ts | `check` | Yes |
| Variants page | tests/visual/pages.spec.ts | `variants` | Yes |
| Page of a saved variant | tests/visual/pages.spec.ts | `variant` | Yes |
| Tags page | tests/visual/pages.spec.ts | `tags` | Yes |
| Page of a tag | tests/visual/pages.spec.ts | `tag` | Yes |

Every run writes a report. If a test fails, it shows the expected, the actual and the different pixels: `npm run test:visual:report` opens it, also after a run in VS Code. On GitHub, it is in the artifact `visual-tests` of the run. The results are also in the Allure report of the website, with the screenshot of every page. After a wanted change, `npm run test:visual:update` writes new screenshots. Look at them before you commit them.
