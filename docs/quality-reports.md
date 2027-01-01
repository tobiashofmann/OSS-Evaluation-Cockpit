<script setup>
import { withBase } from 'vitepress';
</script>

# Quality reports

These reports are about the cockpit itself, not about the projects it evaluates. They are built with every deployment.

| Report | Content |
| --- | --- |
| <a :href="withBase('/reports/allure/')" target="_self">Test results (Allure)</a> | Every unit test and every visual test with its result and duration, the screenshots of the pages, and the trend over the last 20 deployments |
| <a :href="withBase('/reports/coverage/')" target="_self">Code coverage</a> | Lines, branches and functions that the unit tests run |
| <a :href="withBase('/reports/sbom/production.html')" target="_self">SBOM: production</a> | Packages and licenses that the app, the command line and the local server need |
| <a :href="withBase('/reports/sbom/development.html')" target="_self">SBOM: development</a> | The same with all build, test and documentation tools |

## What to know

- **Tests:** the website is only published if all tests pass. A screenshot of every page is compared automatically, the details are checked by hand, see the [test overview](/docs/test-table).
- **Trend:** in the Allure report, open the menu at the top left and choose **Graphs**.
- **Coverage:** covers the logic, the server and the command line. Vue components are not included. At least 70 % is required.
- **SBOM:** a red banner names licenses that are not approved by the OSI and strong copyleft licenses (GPL, AGPL). Creative Commons (CC0, CC-BY) and PSF-2.0 are accepted.

## SBOM files

| Scope | CycloneDX | SPDX |
| --- | --- | --- |
| Production | <a :href="withBase('/reports/sbom/sbom-production.cdx.json')" target="_self">sbom-production.cdx.json</a> | <a :href="withBase('/reports/sbom/sbom-production.spdx.json')" target="_self">sbom-production.spdx.json</a> |
| Development | <a :href="withBase('/reports/sbom/sbom-development.cdx.json')" target="_self">sbom-development.cdx.json</a> | <a :href="withBase('/reports/sbom/sbom-development.spdx.json')" target="_self">sbom-development.spdx.json</a> |

## Build them yourself

`npm run reports` writes the reports to `reports/site/`. `npm run site` builds the whole website in `_site/`. The reports are not available with `npm run docs:dev`.
