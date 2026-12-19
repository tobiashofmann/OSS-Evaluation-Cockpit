// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Steps of the website build: `clean` (before the reports), `strip` (after Allure), `sbom` (readable SBOM reports) and
 * `assemble` (the finished site in `_site/`). Used by `npm run reports` and `npm run site`.
 */
import { assembleSite, cleanReports, REPORTS_DIR, SITE_DIR, stripAnalytics, writeSbomReports } from '../src/cli/site';

const root = process.cwd();
const steps: Record<string, () => Promise<string>> = {
  clean: async () => (await cleanReports(root), 'Old reports removed'),
  strip: async () => `Allure report: ${await stripAnalytics(`${REPORTS_DIR}/allure`)} analytics block(s) removed`,
  sbom: async () => (await writeSbomReports('reports/sbom', `${REPORTS_DIR}/sbom`), `SBOM reports written to ${REPORTS_DIR}/sbom`),
  assemble: async () => (await assembleSite(root), `Website written to ${SITE_DIR}`),
};

try {
  const step = steps[process.argv[2] ?? ''];
  if (!step) throw new Error(`Usage: tsx scripts/site.ts ${Object.keys(steps).join('|')}`);
  console.log(await step());
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
