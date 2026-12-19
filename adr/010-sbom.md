# ADR-010: Software bill of materials for production and development

- Status: accepted
- Date: 2026-11-26

## Context
We want to know which components the product and its development use, to react to vulnerabilities in the supply chain. `npm sbom` writes CycloneDX and SPDX without further dependencies. Its option `--omit dev` is not reliable: with npm 12.2.2 it left out 100 non-development packages of this project, among them `vue`, `yaml` and `semver`.

## Decision
- `npm run sbom` writes two SBOMs to `reports/sbom/`, each as CycloneDX JSON and SPDX JSON.
- **Development:** the output of `npm sbom` for the whole installed tree. Repeated entries are removed, because npm 10 lists a package once per installation path under the same id.
- **Production:** the same document reduced to the packages reachable from `dependencies` in `package-lock.json`. Required peer dependencies are followed, optional peer dependencies (build tools such as `vite` or `typescript`) are not.
- The production SBOM covers all run-time dependencies of web app, CLI and local server as one product.
- Generation fails if a required package is missing in the npm output, so an incomplete SBOM is never written.
- CI uploads the files as artifact `sbom`. They are not committed. The website publishes them with a readable report (ADR-018).

## Consequences
- No new dependency; the filtering is our own code and has unit tests.
- The production SBOM lists installed packages, not only the code bundled into `dist/`.
- Platform-specific optional packages are listed only if installed, so SBOMs from different operating systems can differ.
- `tsx` is deliberately not a production dependency. Although the npm scripts use it to start the CLI and the server, it is listed only in the development SBOM.
