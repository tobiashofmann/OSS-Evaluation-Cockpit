// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Puts the website together (ADR-018): the VitePress pages at the root, the app in `app/`, the quality reports in
 * `reports/`.
 */
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderSbomReport, type ReportSbom } from './sbomReport';

/** Folder of the finished website. */
export const SITE_DIR = '_site';
/** Folder with everything that is published under `reports/`. */
export const REPORTS_DIR = 'reports/site';

/** The parts of the website: built folder, target folder in the site, and the command that builds it. */
const PARTS = [
  { from: 'docs/.vitepress/dist', to: '', command: 'npm run docs:build' },
  { from: 'dist', to: 'app', command: 'npm run build' },
  { from: REPORTS_DIR, to: 'reports', command: 'npm run reports' },
] as const;

/**
 * Copies the built parts into {@link SITE_DIR}, which is emptied first.
 * @param root project directory
 * @throws Error if a part was not built, so an incomplete site is never published
 */
export async function assembleSite(root: string): Promise<void> {
  for (const { from, command } of PARTS) {
    const found = await stat(join(root, from)).catch(() => undefined);
    if (!found?.isDirectory()) throw new Error(`${from} is missing, run "${command}" first`);
  }
  const site = join(root, SITE_DIR);
  await rm(site, { recursive: true, force: true });
  for (const { from, to } of PARTS) await cp(join(root, from), join(site, to), { recursive: true });
}

/**
 * Writes the readable reports next to copies of the SBOM files.
 * @param sbomDir folder with the files of `npm run sbom`
 * @param outDir target folder, created if needed
 * @param now time of creation
 */
export async function writeSbomReports(sbomDir: string, outDir: string, now = new Date()): Promise<void> {
  await cp(sbomDir, outDir, { recursive: true });
  for (const [scope, label] of [['production', 'Production'], ['development', 'Development']] as const) {
    const sbom = JSON.parse(await readFile(join(sbomDir, `sbom-${scope}.cdx.json`), 'utf8')) as ReportSbom;
    await writeFile(join(outDir, `${scope}.html`), renderSbomReport(sbom, label, now));
  }
}

const ANALYTICS = /<script async src="https:\/\/www\.googletagmanager\.com\/[^"]*"><\/script>\s*<script>(?:(?!<\/script>)[\s\S])*<\/script>/g;

/**
 * Removes Google Analytics from the Allure report. Allure 3 always embeds it and has no switch, but the website must
 * not track its visitors.
 * @param dir folder of the report
 * @returns the number of removed blocks
 * @throws Error if a reference is left, for example because a new Allure version embeds it in another way
 */
export async function stripAnalytics(dir: string): Promise<number> {
  let removed = 0;
  for (const entry of await readdir(dir, { recursive: true })) {
    if (!entry.endsWith('.html')) continue;
    const file = join(dir, entry);
    const html = await readFile(file, 'utf8');
    const clean = html.replace(ANALYTICS, () => (removed++, ''));
    if (clean.includes('googletagmanager')) throw new Error(`${file} still contains Google Analytics`);
    if (clean !== html) await writeFile(file, clean);
  }
  return removed;
}

/**
 * Removes the reports of an earlier run. The Allure history stays: the trend charts build on it.
 * @param root project directory
 */
export async function cleanReports(root: string): Promise<void> {
  for (const dir of ['reports/allure-results', ...['coverage', 'allure', 'sbom'].map((name) => `${REPORTS_DIR}/${name}`)]) {
    await rm(join(root, dir), { recursive: true, force: true });
  }
  await mkdir(join(root, REPORTS_DIR), { recursive: true });
}
