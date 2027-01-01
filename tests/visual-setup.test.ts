// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { browserArgs, buildIsOutdated, runBrowser } from '../src/cli/visualTests';
import type { Runner } from '../src/cli/visualTests';

/** Project directory with an installed Playwright. */
async function project(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'cockpit-visual-'));
  await mkdir(join(root, 'node_modules/playwright-core'), { recursive: true });
  await writeFile(join(root, 'node_modules/playwright-core/package.json'), '{"version":"1.2.3"}');
  return root;
}

/** Writes a file with a fixed time of its last change. */
async function put(root: string, path: string, changed: string): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), '');
  await utimes(join(root, path), new Date(changed), new Date(changed));
}

describe('setup of the visual tests: browser', () => {
  it('sees only the Playwright package, is only open on this computer and has a secret address', () => {
    const args = browserArgs('/repo', '1.2.3', '/secret');
    const values = (name: string): string[] => args.filter((_, i) => args[i - 1] === name);
    expect(values('--volume')).toEqual(['/repo/node_modules/playwright-core:/playwright-core:ro']);
    expect(values('--publish')).toEqual(['127.0.0.1:5198:5198']);
    expect(values('--path')).toEqual(['/secret']);
    expect(args).toContain('mcr.microsoft.com/playwright:v1.2.3-noble');
  });

  it('starts with the first program that runs, removes a leftover container and returns the exit code', async () => {
    const calls: string[] = [];
    const runner: Runner = {
      succeeds: (command, args) => { calls.push(`${command} ${args.join(' ')}`); return command === 'docker'; },
      foreground: (command, args) => { calls.push(`${command} ${args[0]}`); return Promise.resolve(3); },
    };
    expect(await runBrowser(await project(), '/secret', runner)).toBe(3);
    expect(calls).toEqual(['podman info', 'docker info', 'docker rm --force cockpit-visual-tests', 'docker run']);
  });

  it('says what is missing if no container program runs', async () => {
    const runner: Runner = { succeeds: () => false, foreground: () => Promise.reject(new Error('must not start')) };
    await expect(runBrowser(await project(), '/secret', runner)).rejects.toThrow(/Podman or Docker/);
    await expect(runBrowser(await project(), undefined, runner)).rejects.toThrow(/secret path/);
  });
});

describe('setup of the visual tests: build and screenshots', () => {
  it('builds the app if there is no build or the source is newer', async () => {
    const root = await project();
    await put(root, 'src/ui/main.ts', '2026-06-15T10:00:00Z');
    expect(await buildIsOutdated(root)).toBe(true);
    await put(root, 'dist/index.html', '2026-06-15T11:00:00Z');
    expect(await buildIsOutdated(root)).toBe(false);
    await put(root, 'src/ui/pages/New.vue', '2026-06-15T12:00:00Z');
    expect(await buildIsOutdated(root)).toBe(true);
  });

  it('pins an exact Playwright version, which also selects the image', () => {
    const { devDependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as { devDependencies: Record<string, string> };
    expect(devDependencies['@playwright/test']).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('has exactly one committed screenshot per visual test', () => {
    const spec = readFileSync('tests/visual/pages.spec.ts', 'utf8');
    const names = [...spec.matchAll(/^ {2}\['([\w-]+)', |toHaveScreenshot\('([\w-]+)\.png'\)/gm)].map((m) => m[1] ?? m[2]!);
    expect(existsSync('tests/visual/screenshots')).toBe(true);
    expect(readdirSync('tests/visual/screenshots').sort()).toEqual(names.map((n) => `${n}.png`).sort());
  });
});
