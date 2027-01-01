# ADR-018: One website with homepage, app and quality reports

- Status: accepted
- Date: 2026-12-18

## Context
GitHub Pages published only the app. Visitors saw results without an explanation of the project, and the documentation and the quality of the cockpit itself (tests, coverage, dependencies) were only visible in the repository or in CI artifacts. A repository has exactly one Pages site.

## Decision
- The site has three parts: the homepage and documentation at the root, the app under `/app/`, the quality reports under `/reports/`. Each part is built on its own, and `npm run site` puts them together.
- **VitePress** builds the homepage. It turns the existing Markdown files into pages, uses Vue and Vite like the app, and has search, dark mode and support for our three languages built in. It is a development dependency and not part of the app.
- The documents stay where they are. `docs/` and `adr/` are read in place, so there is one copy, and links work on GitHub and on the website.
- **Reports:** Allure shows the results of the unit tests and the visual tests (ADR-019) with their trend, Vitest the coverage, and our own page the licenses of the SBOMs (ADR-010). A list of packages in JSON alone does not show a problematic license.
- The site is built in the deployment after the checks (ADR-015), in a job that cannot publish (ADR-017). Each deployment downloads the Allure history of the previous one, so the trend needs no storage.
- The site contains no analytics. Allure embeds Google Analytics without a switch, so the build removes it and fails if a trace is left.

## Consequences
- The app works under any path, because it uses relative addresses and hash routes.
- The tests run twice in a deployment, once as a check and once for the reports. This costs seconds.
- A failed deployment of the reports also stops the publication of new results.
- VitePress 1 brings its own older version of Vite next to the one of the app.
