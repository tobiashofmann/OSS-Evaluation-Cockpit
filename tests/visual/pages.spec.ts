// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Fast visual regression tests: open a page, check that it works, compare one screenshot. They find a broken build or
 * page early and do not test details. Run with `npm run test:visual`.
 */
import { expect, test } from './app';
import { LATEST_RUN, TAG, VARIANT_ID, idOf } from './fixture';

/** Name of the screenshot, address and a text that shows that the page has loaded. */
const PAGES: [name: string, route: string, text: string][] = [
  ['projects', '/projects', 'Projects (4)'],
  ['project-green', `/project/${idOf('green')}`, 'Test History (3)'],
  ['project-blue', `/project/${idOf('blue')}`, 'Test History (3)'],
  ['project-yellow', `/project/${idOf('yellow')}`, 'Test History (3)'],
  ['project-red', `/project/${idOf('red')}`, 'Test History (3)'],
  ['run', `/project/${idOf('yellow')}/run/${LATEST_RUN}`, 'Run 3 of 3 for yellow-plugin'],
  ['test-project', `/test/${idOf('green')}`, 'Checks (9 of 9 selected)'],
  ['results', '/results', 'Test Runs (12)'],
  ['test-suite', '/test-suite', 'Checks (9)'],
  ['check', '/check/rule5', 'Latest Results (4)'],
  ['variants', '/variants', 'Variants (2)'],
  ['variant', `/variant/${VARIANT_ID}`, 'Linked Projects'],
  ['tags', '/tags', 'Tags (2)'],
  ['tag', `/tag/${TAG}`, 'Projects (2)'],
];

for (const [name, route, text] of PAGES) {
  test(name, async ({ page, open }) => {
    await open(route);
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
}

test.describe('read-only app', () => {
  test.use({ flavor: 'static' });
  test('projects-read-only', async ({ page, open }) => {
    await open('/projects');
    await expect(page.getByText('Read-only', { exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot('projects-read-only.png');
  });
});

test.describe('dark theme', () => {
  test.use({ colorScheme: 'dark' });
  test('projects-dark', async ({ page, open }) => {
    await open('/projects');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByText('Projects (4)', { exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot('projects-dark.png');
  });
});

test.describe('German', () => {
  test.use({ locale: 'de-DE' });
  test('projects-german', async ({ page, open }) => {
    await open('/projects');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(page.getByText('Projekte (4)', { exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot('projects-german.png');
  });
});
