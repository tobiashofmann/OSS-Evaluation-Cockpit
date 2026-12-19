// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdtemp, realpath, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isEntryPoint } from '../src/cli/entry';

describe('entry point check', () => {
  it('recognizes the started script, also with spaces and special characters in the path or through a link', async () => {
    const dir = await realpath(await mkdtemp(join(tmpdir(), 'cockpit entry #1 ')));
    const script = join(dir, 'my script.ts');
    await writeFile(script, '');
    await symlink(script, join(dir, 'link.ts'));
    const url = pathToFileURL(script).href;
    expect(url).toContain('%20');
    expect(isEntryPoint(url, script)).toBe(true);
    expect(isEntryPoint(url, join(dir, 'link.ts'))).toBe(true);
  });
  it('is false for another module, a missing script or none', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cockpit-entry-'));
    await writeFile(join(dir, 'a.ts'), '');
    expect(isEntryPoint('file:///elsewhere.ts', join(dir, 'a.ts'))).toBe(false);
    expect(isEntryPoint('file:///elsewhere.ts', join(dir, 'missing.ts'))).toBe(false);
    expect(isEntryPoint('file:///elsewhere.ts', '')).toBe(false);
    expect(isEntryPoint(import.meta.url)).toBe(false);
  });
});
