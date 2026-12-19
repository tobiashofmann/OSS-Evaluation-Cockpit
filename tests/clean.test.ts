// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clean, GENERATED_PATHS } from '../src/cli/clean';

let root: string;

/** Creates a file below the temporary project, including its folders. */
async function file(path: string): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), 'x');
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'clean-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('clean', () => {
  it('removes every generated artifact', async () => {
    for (const path of GENERATED_PATHS) await file(`${path}/nested/file.txt`);

    expect(await clean(root)).toEqual(GENERATED_PATHS);
    for (const path of GENERATED_PATHS) expect(existsSync(join(root, path)), path).toBe(false);
  });

  it('keeps results, tokens, dependencies, configuration and sources', async () => {
    const kept = ['data/index.json', '.env', 'node_modules/pkg/dist/index.js', 'config/config.json', 'src/cli/clean.ts', 'package.json', 'docs/index.md', 'docs/.vitepress/config.mts'];
    for (const path of [...kept, 'dist/data/index.json']) await file(path);

    expect(await clean(root)).toEqual(['dist']);
    for (const path of kept) expect(existsSync(join(root, path)), path).toBe(true);
  });

  it('removes nothing if there is nothing to clean', async () => {
    expect(await clean(root)).toEqual([]);
  });

  it('removes a linked folder but not its target', async () => {
    await file('data/index.json');
    await symlink(join(root, 'data'), join(root, 'dist'), 'junction');

    expect(await clean(root)).toEqual(['dist']);
    expect(existsSync(join(root, 'dist'))).toBe(false);
    expect(existsSync(join(root, 'data/index.json'))).toBe(true);
  });
});
