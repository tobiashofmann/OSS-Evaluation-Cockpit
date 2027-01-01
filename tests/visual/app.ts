// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { expect, test as base } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import { NOW, dataFiles } from './fixture';

/** Made-up address of the app. Nothing listens there: every request is answered by {@link answer}. */
const ORIGIN = 'http://cockpit.test';
const DIST = 'dist';
const SCREENSHOTS = 'tests/visual/screenshots';
const FONTS = 'node_modules/@sap-theming/theming-base-content/';
/** UI5 loads its fonts from this address; the tests use the files of the installed package. */
const FONT_URL = /^https:\/\/cdn\.jsdelivr\.net\/npm\/@sap-theming\/theming-base-content@[^/]+\/(content\/.+\.woff2)$/;
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.md': 'text/markdown' };
const files = dataFiles();

/** Options and helpers of the visual tests. */
interface AppFixtures {
  /** `server`: the app shows the buttons of the local server. `static`: the read-only app. */
  flavor: 'server' | 'static';
  /** Everything that went wrong in the page; a test fails if it is not empty. */
  problems: string[];
  /** Opens a page of the app, for example `/projects`. */
  open: (route: string) => Promise<void>;
}

/** Answers a request of the page from the build, the fixture data or the font package; anything else is a problem. */
async function answer(route: Route, flavor: AppFixtures['flavor'], problems: string[]): Promise<void> {
  const url = route.request().url();
  const font = FONT_URL.exec(url)?.[1];
  if (font) return route.fulfill({ path: join(FONTS, normalize(font)), contentType: TYPES['.woff2'], headers: { 'access-control-allow-origin': '*' } });
  const { origin, pathname } = new URL(url);
  const path = decodeURIComponent(pathname);
  if (origin === ORIGIN) {
    // The read-only app gets the start page for an unknown address, as on a static web server.
    if (path === '/api/capabilities') return flavor === 'server' ? route.fulfill({ json: { write: true, flavor: 'server' } }) : route.fulfill({ contentType: 'text/html', body: '' });
    if (path === '/api/jobs/current') return route.fulfill({ json: { job: null } });
    if (path === '/api/projects') return route.fulfill({ json: { projects: (JSON.parse(files.get('index.json')!) as { projects: unknown[] }).projects } });
    const data = path.startsWith('/data/') ? files.get(path.slice('/data/'.length)) : undefined;
    if (data !== undefined) return route.fulfill({ body: data, contentType: TYPES[extname(path)] });
    const file = join(DIST, path === '/' ? 'index.html' : normalize(path));
    // `dist/data` holds the real results, which must never appear in a screenshot.
    if (!path.startsWith('/data/') && existsSync(file) && statSync(file).isFile()) return route.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' });
  }
  problems.push(`Unexpected request: ${route.request().method()} ${url}`);
  return route.abort();
}

/** Collects errors of the page. */
function watch(page: Page, problems: string[]): void {
  page.on('pageerror', (error) => problems.push(`Error in the page: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`Console error: ${message.text()}`); });
}

/** Playwright test with the app, its fixture data and a fixed date. */
export const test = base.extend<AppFixtures>({
  flavor: ['server', { option: true }],
  problems: async ({ page }, use, testInfo) => {
    const problems: string[] = [];
    watch(page, problems);
    await use(problems);
    expect(problems, 'The page works without errors and unexpected requests').toEqual([]);
    // Playwright only adds images of failed tests to a report. A passed page looks like its screenshot, which has the name of the test.
    if (testInfo.status === 'passed') await testInfo.attach('screenshot', { path: join(SCREENSHOTS, `${testInfo.title}.png`), contentType: 'image/png' });
  },
  open: async ({ page, flavor, problems }, use) => {
    await page.clock.setFixedTime(NOW);
    await page.route('**/*', (route) => answer(route, flavor, problems));
    await use(async (route) => {
      await page.goto(`${ORIGIN}/#${route}`);
      await page.waitForLoadState('networkidle');
      await page.evaluate(async () => { await document.fonts.ready; });
    });
  },
});
export { expect };
