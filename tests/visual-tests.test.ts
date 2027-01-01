// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { containerArgs, runVisualTests, visualTestImage } from '../src/cli/visualTests';
import type { Run } from '../src/cli/visualTests';

/** Project directory with an installed Playwright. */
async function project(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'cockpit-visual-'));
  await mkdir(join(root, 'node_modules/@playwright/test'), { recursive: true });
  await writeFile(join(root, 'node_modules/@playwright/test/package.json'), '{"version":"1.2.3"}');
  return root;
}

describe('visual test container', () => {
  it('has no network and sees neither secrets nor the real results', () => {
    const args = containerArgs({ root: '/repo', args: ['--update-snapshots=all'] }, 'podman', '1.2.3');
    expect(args).toContain('--network=none');
    const mounts = args.filter((_, i) => args[i - 1] === '--volume');
    expect(mounts.filter((m) => !m.endsWith(':ro'))).toEqual(['/repo/tests:/work/tests', '/repo/reports:/work/reports']);
    expect(mounts.some((m) => /^\/repo(\/\.env|\/data)?:/.test(m))).toBe(false);
    expect(args.slice(-5)).toEqual(['mcr.microsoft.com/playwright:v1.2.3-noble', 'node', 'node_modules/@playwright/test/cli.js', 'test', '--update-snapshots=all']);
  });

  it('sets the user only for Docker, because Podman maps it by itself', () => {
    expect(containerArgs({ root: '/repo', user: '501:20' }, 'docker', '1.2.3')).toEqual(expect.arrayContaining(['--user', '501:20']));
    expect(containerArgs({ root: '/repo', user: '501:20' }, 'podman', '1.2.3')).not.toContain('--user');
  });

  it('uses the first program that runs and returns the exit code of the tests', async () => {
    const calls: string[] = [];
    const run: Run = (command, args) => { calls.push(`${command} ${args[0]}`); return args[0] === 'info' ? (command === 'docker' ? 0 : 125) : 3; };
    expect(await runVisualTests({ root: await project(), run })).toBe(3);
    expect(calls).toEqual(['podman info', 'docker info', 'docker run']);
  });

  it('says what is missing if no container program runs', async () => {
    await expect(runVisualTests({ root: await project(), run: () => undefined })).rejects.toThrow(/Podman or Docker/);
  });

  it('pins an exact Playwright version, which also selects the image', () => {
    const { devDependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as { devDependencies: Record<string, string> };
    expect(devDependencies['@playwright/test']).toMatch(/^\d+\.\d+\.\d+$/);
    expect(visualTestImage('1.2.3')).toBe('mcr.microsoft.com/playwright:v1.2.3-noble');
  });

  it('has exactly one committed screenshot per visual test', () => {
    const spec = readFileSync('tests/visual/pages.spec.ts', 'utf8');
    const names = [...spec.matchAll(/^ {2}\['([\w-]+)', |toHaveScreenshot\('([\w-]+)\.png'\)/gm)].map((m) => m[1] ?? m[2]!);
    expect(existsSync('tests/visual/screenshots')).toBe(true);
    expect(readdirSync('tests/visual/screenshots').sort()).toEqual(names.map((n) => `${n}.png`).sort());
  });
});
