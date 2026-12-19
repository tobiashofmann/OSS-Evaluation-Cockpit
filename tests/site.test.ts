// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { classifyLicense, renderSbomReport } from '../src/cli/sbomReport';
import { assembleSite, cleanReports, stripAnalytics, writeSbomReports } from '../src/cli/site';

let root: string;
const file = async (path: string, text = path): Promise<void> => {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), text);
};
const read = (path: string): Promise<string> => readFile(join(root, path), 'utf8');

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'site-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('website (ADR-018)', () => {
  it('puts homepage, app and reports together and removes old files', async () => {
    for (const path of ['docs/.vitepress/dist/index.html', 'dist/index.html', 'reports/site/allure/index.html', '_site/old.html']) await file(path);
    await assembleSite(root);
    expect(await read('_site/index.html')).toBe('docs/.vitepress/dist/index.html');
    expect(await read('_site/app/index.html')).toBe('dist/index.html');
    expect(await read('_site/reports/allure/index.html')).toBe('reports/site/allure/index.html');
    expect(existsSync(join(root, '_site/old.html'))).toBe(false);
  });

  it('names the missing part and keeps the last site', async () => {
    for (const path of ['docs/.vitepress/dist/index.html', 'reports/site/x', '_site/old.html']) await file(path);
    await expect(assembleSite(root)).rejects.toThrow('dist is missing, run "npm run build" first');
    expect(existsSync(join(root, '_site/old.html'))).toBe(true);
  });

  it('removes old reports but keeps the Allure history', async () => {
    for (const path of ['reports/allure-results/a.json', 'reports/site/allure/index.html', 'reports/site/allure-history.jsonl', 'reports/junit.xml']) await file(path);
    await cleanReports(root);
    expect(['reports/allure-results', 'reports/site/allure', 'reports/site/allure-history.jsonl', 'reports/junit.xml'].map((p) => existsSync(join(root, p)))).toEqual([false, false, true, true]);
  });

  it('writes a readable report for both SBOMs next to the files', async () => {
    for (const scope of ['production', 'development']) await file(`sbom/sbom-${scope}.cdx.json`, JSON.stringify({ components: [{ name: `only-${scope}` }] }));
    await writeSbomReports(join(root, 'sbom'), join(root, 'out'));
    expect(await read('out/production.html')).toContain('only-production');
    expect(await read('out/development.html')).toContain('only-development');
    expect(existsSync(join(root, 'out/sbom-production.cdx.json'))).toBe(true);
  });
});

describe('analytics in the Allure report', () => {
  const tag = '<script async src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>\n<script>gtag("config", "G-1");</script>';

  it('is removed, other scripts stay', async () => {
    await file('allure/index.html', `<head>${tag}<script>app()</script></head>`);
    await file('allure/data/other.html', '<p>x</p>');
    expect(await stripAnalytics(join(root, 'allure'))).toBe(1);
    expect(await read('allure/index.html')).toBe('<head><script>app()</script></head>');
  });

  it('stops the build if a reference is left', async () => {
    await file('allure/index.html', '<script src="https://www.googletagmanager.com/new.js"></script>');
    await expect(stripAnalytics(join(root, 'allure'))).rejects.toThrow('still contains Google Analytics');
  });
});

describe('SBOM report', () => {
  it.each([
    ['MIT', true, 'Permissive', false],
    ['MPL-2.0', true, 'Weak copyleft', false],
    ['GPL-3.0-only', true, 'Copyleft', true],
    ['CC0-1.0', false, 'Permissive', false],
    ['PSF-2.0', false, 'Permissive', false],
    ['CC-BY-NC-4.0', false, 'Unknown', true],
    ['My License', null, 'Unknown', true],
    ['(GPL-2.0-only OR MIT)', true, 'Permissive', false],
    ['MIT AND GPL-2.0-only', true, 'Copyleft', true],
    ['MIT AND (ISC OR GPL-2.0-only)', null, 'Unknown', true],
  ])('assesses %s', (label, osiApproved, category, flagged) => {
    expect(classifyLicense(label)).toEqual({ osiApproved, category, flagged });
  });

  const render = (components: Parameters<typeof renderSbomReport>[0]['components']): string =>
    renderSbomReport({ metadata: { component: { name: 'cockpit', version: '1.0.0' } }, components }, 'Production', new Date('2026-12-18T10:00:00Z'));

  it('lists licenses and components, linked to the repository', () => {
    const html = render([
      { name: 'b', version: '2.0.0', licenses: [{ license: { id: 'MIT' } }], externalReferences: [{ type: 'vcs', url: 'git+https://github.com/o/b.git' }] },
      { name: 'a', group: '@x', version: '1.0.0', licenses: [{ license: { id: 'MIT' } }, { license: { id: 'MIT' } }] },
    ]);
    expect(html).toContain('cockpit 1.0.0 · 2 third-party components · 2026-12-18 10:00 UTC');
    expect(html).toContain('<a href="https://github.com/o/b.git" rel="noopener">b</a>');
    expect(html).toContain('<td>MIT</td><td class="num">2</td><td class="num">100.0 %</td>');
    expect(html).toContain('No license needs a check');
    expect(html.indexOf('@x/a')).toBeLessThan(html.indexOf('>b</a>'));
  });

  it('names the packages behind a license that needs a check, also without any license', () => {
    const html = render([{ name: 'g', version: '1.0.0', licenses: [{ expression: 'GPL-3.0-only' }] }, { name: 'n', version: '3.0.0' }]);
    expect(html).toContain('<li>GPL-3.0-only: g 1.0.0</li>');
    expect(html).toContain('<li>Unknown: n 3.0.0</li>');
  });

  it('escapes text of packages and links only web addresses', () => {
    const html = render([{ name: '<img src=x>', licenses: [{ license: { name: '"><script>' } }], externalReferences: [{ type: 'website', url: 'javascript:alert(1)' }] }]);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('"><script>');
    expect(html).not.toContain('javascript:');
  });
});
