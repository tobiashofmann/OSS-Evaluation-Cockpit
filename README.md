# OSS Evaluation Cockpit

Evaluates open source projects on GitHub and GitLab against a configurable rule set and shows the results in a Fiori Horizon web app. There is no backend and no database: a CI workflow runs the rules, commits the results as JSON files in `data/` (this is the result history), and the static app is published on GitHub Pages.

- Vue 3 + UI5 Web Components, TypeScript (strict), Vite
- Themes: Horizon light and dark (system, light or dark); languages: English, German, Brazilian Portuguese
- 49 built-in rules (specified in [RULES.md](RULES.md), German) plus user rules loaded from config-listed modules

## Two flavors

| Flavor | How | What it can do |
| --- | --- | --- |
| **Read-only** | the static build on GitHub Pages under `/app/` (`deploy.yml`) | shows all screens from the committed result files |
| **Local server** | `npm start` (<http://127.0.0.1:5174>) | everything above plus Add/Edit/Delete Project, Test Project (ad hoc, variants), variants editor, batch runs, editing tags, importing the dependencies of a package.json as projects ([ADR-007](adr/007-two-flavors-local-server-and-read-only.md)) |

The app detects the flavor itself; write buttons only appear with the server. For development use `npm run dev:server` together with `npm run dev`.

The server listens on 127.0.0.1 only and writes `config/repos.json`, `config/variants/*.json` and `data/`. See [ADR-007](adr/007-two-flavors-local-server-and-read-only.md).

## Quick start

Requires Node 24 (see [.nvmrc](.nvmrc); `nvm use` selects it).

```bash
npm ci
npm run sample-data   # demo data in data/ (no tokens needed)
npm run dev           # http://localhost:5173
```

| Command | Purpose |
| --- | --- |
| `npm run dev` / `build` / `preview` | Dev server, production build (type-check first), preview of the build (read-only) |
| `npm run clean` | Remove all generated artifacts: `dist/`, `coverage/`, `reports/`, `_site/`, the VitePress build and the caches. `data/`, `.env` and `node_modules` are kept |
| `npm start` | Builds the app and starts the local server flavor with write API; options follow `--`, e.g. `npm start -- --port 8080` |
| `npm run serve` / `dev:server` | Local server flavor without building first, or with file watching |
| `npm run lint` | ESLint and `vue-tsc --noEmit`; run before every commit |
| `npm test` / `npm run test:coverage` | Vitest; coverage must stay at 70% or more. Both write a JUnit XML report to `reports/junit.xml` |
| `npm run test:visual` | Open every page and compare screenshots. Needs Podman or Docker for the browser, see [ADR-019](adr/019-visual-tests-in-a-container.md). Also runs in VS Code with the extension Playwright Test. `npm run test:visual:report` shows the differences of the last run, `npm run test:visual:update` writes new screenshots after a wanted change |
| `npm run evaluate` | Run all rules for `config/repos.json` and write `data/` (needs tokens, see below). Options: `-- --variant default\|all\|<id>`, `-- --only <project id,...>` |
| `npm run evaluate -- --parallel 8` | Number of rules of a project that run at the same time (default 4, `1` = one after the other) |
| `npm run evaluate -- --timeout 60` | Time limit of one API request in seconds (default 30, see [ADR-012](adr/012-api-timeouts.md)) |
| `npm run evaluate -- --quiet` | Only one result line per project instead of the progress view |
| `npm run migrate-data` | Convert old single-file project results (`data/projects/<id>.json`) to the one-file-per-run layout (ADR-009) |
| `npm run sbom` | Write both SBOMs to `reports/sbom/`, each as CycloneDX (`.cdx.json`) and SPDX (`.spdx.json`). Needs `npm ci` first |
| `npm run sbom:prod` | Only the production SBOM: the packages the released product needs (`dependencies` and what they require), see [ADR-010](adr/010-sbom.md) |
| `npm run sbom:dev` | Only the development SBOM: every installed package, including build and test tools |
| `npm run docs:dev` / `docs:build` | The website in `docs/` (VitePress) with hot reload, or its build |
| `npm run reports` | Quality reports for the website in `reports/site/`: Allure (unit and visual tests), coverage and SBOM. Needs Podman or Docker for the visual tests |
| `npm run site` | Build the whole website in `_site/`: homepage, app and reports, as GitHub Pages serves it |
| `npm run sample-data` | Write demo data into `data/` (marked `sample: true`) |
| `npm run token -- set\|delete\|status` | Store, remove or list tokens in the macOS Keychain |

`npm run evaluate` shows its progress. In a terminal the running project is redrawn in place: rules grouped as running, passed, failed, failed to run, skipped and waiting, with a counter completed/running/total for rules and projects. A finished project shrinks to one summary line. Without a terminal (CI logs) one line per finished rule is written. `NO_COLOR` turns colors off.

### Which rules a run uses

A variant linked to a project is only used when the run asks for it. Without `--variant`, every project is evaluated with the default rules of `config/config.json`.

| Command | What runs |
| --- | --- |
| `npm run evaluate` | The default rules for every project (same as `--variant default`) |
| `npm run evaluate -- --variant <id>` | Only that variant, for the projects linked to it |
| `npm run evaluate -- --variant all` | The default rules for every project, then each variant for its linked projects. A linked project gets two runs. The weekly workflow uses this |

`--only <project id,...>` limits any of these to the named projects; with `--variant <id>` they need not be linked to the variant. In the local server, **Test All** evaluates each project with the variant of its latest run; a project that was never tested, whose latest run was an ad hoc selection, or whose variant was deleted gets the default rules.

## Configuration

| File | Content |
| --- | --- |
| `config/config.json` | The 49 rules: `enabled`, `prio` (0-3), `platforms`, `projectTypes` (types the rule applies to; missing = all, see [ADR-013](adr/013-project-types.md)), title, description and thresholds in `config`. Optional `pluginRules`: module paths of your own rules. JSON or YAML. Schema: `config/config.schema.json` |
| `scoring` in `config/config.json` | Tolerances of the built-in variant: `optionalTolerance` (2) and `infoTolerance` (3) failed optional and informative checks still count as green. See [ADR-008](adr/008-variants-tolerances-and-tags-as-config-files.md) |
| `retention` in `config/config.json` | Optional `{ "maxRunsPerProject": 200 }`: older runs are deleted after a new run. Default: keep every run. A single run can be deleted in the local server (run page) |
| `config/variants/<id>.json` | Optional variants: name, description, `optionalTolerance` and `infoTolerance` (failures allowed for green, ADR-008), rule overrides, linked projects. Schema: `config/variant.schema.json`. Edited in the Variants screen of the local server or by hand. YAML files (`.yaml`, `.yml`) are read too; saving such a variant in the app replaces the file with JSON, without its comments. See [ADR-008](adr/008-variants-tolerances-and-tags-as-config-files.md) |
| `config/repos.json` | The repositories: `name`, `platform` (`github` default, `gitlab`), `baseUrl` for GitHub Enterprise or self-managed GitLab, `owner`, `repo`, `npmPackage`, `disabledRules`, `default` result overrides. Schema: `config/repos.schema.json`. Every repository needs a `type`: `component` (its code is part of what is delivered), `tooling` (used to develop, build or run, not delivered) or `guidance` (governance, guidelines, audit), see [ADR-013](adr/013-project-types.md). Optional `tags` group projects, for example by development project or department; the Tags tab shows each tag with an overall status (worst tested status), see [ADR-008](adr/008-variants-tolerances-and-tags-as-config-files.md) |

Both files are validated before the first API call. Tokens come from environment variables: `token` (GitHub, used through Octokit) and
`gitlab_token` (GitLab, scope `read_api`). Each token is bound to one host: `token` is only sent to github.com and `gitlab_token` only to gitlab.com. Every other host in `repos.json` needs its own variable, such as `token__github_example_com` (see [ADR-014](adr/014-tokens-bound-to-host.md)). A token is required for every host that appears in `repos.json`. Locally, put them in `.env` (copy `.env.example`), or on macOS store them in the Keychain with `npm run token -- set github` (no file needed).
**How to create and provide the token, locally and in GitHub: [docs/GITHUB-TOKEN.md](docs/GITHUB-TOKEN.md).**

Priorities: 1 critical (failed rule makes the project red), 2 warning (yellow), 3 information (blue), 0 not scored
(shown but not part of the status; most of these rules need admin rights or a license tier and are skipped without them).

The optional `complexity` of a rule (`low`, `medium`, `high`) is a general estimate of the effort to fulfil it. The project page shows it in the next steps of yellow and red projects.

## Writing your own rule

A rule implements `Rule` from `src/core/types.ts`:

```js
// config/plugins/my-rule.mjs
export default {
  id: 'my-rule',                 // must match a key in config.rules
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {       // ctx.provider is the normalized RepoProvider (src/providers/types.ts)
    const project = await ctx.provider.getProject();
    return project.stars !== undefined && project.stars >= config.config.min;
  },
};
```

Add `"pluginRules": ["./plugins/my-rule.mjs"]` and a `rules["my-rule"]` entry (`enabled`, `prio`, `title`, `description`, `config`)
to `config/config.json`. Paths starting with `.` are resolved relative to the config file. Plugins run with full Node
privileges in CI; only list code you trust.
Instead of a boolean, `run` can return `{ result: false, reason: { text: '3 of 10 stars' } }`; the app shows the text with the result. See [ADR-003](adr/003-plugin-rules.md).

## GitHub Actions

| Workflow | Trigger | What it does |
| --- | --- | --- |
| `ci.yml` | push to any branch but `main`, pull request from a fork, called by `deploy.yml` | lint, tests with coverage, build of the app and the website, visual tests (if they fail, the differences are in the artifact `visual-tests`); uploads the JUnit report as artifact `test-results` and the SBOMs as artifact `sbom` |
| `evaluate.yml` | weekly, manual | runs the rules for the default and all variants (`--variant all`), commits `data/` in a separate job (the evaluation itself has no write access, [ADR-017](adr/017-evaluation-without-write-access.md)); the push starts `deploy.yml`, or the workflow calls it if there is no deploy key |
| `deploy.yml` | every push to `main`, called by `evaluate.yml` without a deploy key, manual | runs the checks of `ci.yml` first (once); if they pass, builds the checked commit and publishes it on GitHub Pages: the homepage at the root, the app (with `data/`) under `/app/`, the quality reports under `/reports/` ([ADR-018](adr/018-website-around-the-app.md)). Only `main` is published ([ADR-015](adr/015-ci-triggers.md)) |

Set the repository secrets `EVAL_GITHUB_TOKEN` (falls back to `GITHUB_TOKEN`) and `EVAL_GITLAB_TOKEN`, and enable
Pages with the source "GitHub Actions". A personal token with the scopes named in RULES.md lets more rules (22, 23, 27) return a result.

If `main` is protected, the evaluation needs a deploy key to commit its results: add a key with write access under
**Settings → Deploy keys**, store its private key as the secret `EVAL_DEPLOY_KEY` of the environment `evaluation-commit`
(limit this environment to the branch `main`), and add "Deploy keys" to the bypass list of the ruleset.

## Documentation

- The website (VitePress, sources in `docs/`): homepage, quickstart, these documents and the quality reports (Allure, coverage, SBOM)
- [docs/GITHUB-TOKEN.md](docs/GITHUB-TOKEN.md): set up the GitHub token (Octokit), locally and in GitHub Actions
- [docs/UI-DESIGN.md](docs/UI-DESIGN.md): UI design specification (read before changing screens)
- [docs/test-table.md](docs/test-table.md): what is tested, where, and whether it is automated, with general assumptions and the steps of the manual tests
- [adr/](adr/): architecture decisions and their reasons (stack, no database, plugins, API access, security, results in Git, two flavors, variants, CI)
- [design/](design/): the screen mocks (`MOCK.md`, `screen-mocks.html`) the UI follows
- [RULES.md](RULES.md): specification of all rules (German)

## Project layout

```
src/core        types, rule engine, registry, plugins, status, config validation, results model
src/rules       rule1 ... rule49
src/providers   GitHub (Octokit) and GitLab providers, HTTP client, npm/OSV/Scorecard helpers, website check
src/cli         evaluate command (CI runner), variant files, Keychain, token command
src/server      local server flavor: Express app, projects/variants/evaluate API, job runner
src/ui          Vue app (pages, components, i18n, theme)
config/         config.json, repos.json and their JSON schemas
data/           result files written by the evaluate command (committed): projects/<id>/index.json (summary) and projects/<id>/runs/<runId>.json (one file per run), notes/<id>.md (Markdown notes)
```

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains the templates, the build and the tests.

## License

Apache License 2.0, see [LICENSE](LICENSE). Code files carry the SPDX identifier `Apache-2.0`.
