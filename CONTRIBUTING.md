# Contributing

Contributions are welcome: issues and pull requests. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Issues

[Open an issue](https://github.com/tobiashofmann/OSS-Evaluation-Cockpit/issues/new/choose) and choose a template:

| Template | Use it to |
| --- | --- |
| Report a bug | report something that does not work, or a check with a wrong result |
| Request a feature | suggest an improvement or a new check |
| Add a project | suggest an open source project to evaluate |
| Request a project flavor | ask for an exception from the default checks for one project |

Do not report security vulnerabilities in an issue. See the [security policy](SECURITY.md).

## Pull requests

1. For a larger change, open an issue first, so we can agree on the solution.
2. Fork the repository and create a branch `feat/<name>` from `main`.
3. Make your change. Add or update unit tests, and update the [test overview](docs/test-table.md).
4. Run the checks below.
5. Open a pull request to `main` and name the issue, for example `Closes #12`.

**All checks must pass.** They also run on GitHub for every pull request. A pull request with failing checks is not merged.

## Build and test

You need Git and Node.js 24. No token is needed.

```bash
npm ci          # install the dependencies
npm run dev     # start the app at http://localhost:5173
```

Run these checks before you open a pull request:

```bash
npm run lint            # code style and types
npm run test:coverage   # unit tests, at least 70 % coverage
npm run build           # build the app
npm run test:visual     # compare screenshots of all pages
npm run docs:build      # build the website, finds dead links
```

The visual tests need [Podman](https://podman.io) or Docker. Without it, leave them out: GitHub runs them for your pull request. They also run in VS Code with the extension Playwright Test. If a test fails, `npm run test:visual:report` shows the differences. If you changed a screen on purpose, run `npm run test:visual:update`, check the new images in `tests/visual/screenshots/` and commit them.

To run a single test file: `npx vitest run tests/<name>.test.ts`. More commands are in the [README](README.md#quick-start).

## Good to know

- Use TypeScript and document functions with TSDoc.
- New code files start with the two license comment lines that the existing files have.
- Texts of the app are needed in English, German and Brazilian Portuguese (`src/ui/i18n/`).
- Read the [UI design](docs/UI-DESIGN.md) before you change a screen. The visual tests only check that each page opens and looks right. Describe how you checked the rest.
- Never commit tokens or your `.env` file.

Your contribution is published under the [Apache License 2.0](LICENSE).
