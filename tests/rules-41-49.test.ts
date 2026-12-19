// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { RuleOutcome } from '../src/core/types';
import { describe, expect, it } from 'vitest';
import { NotDeterminableError } from '../src/core/errors';
import type { Release } from '../src/providers/types';
import { rule17 } from '../src/rules/rule17';
import { rule41 } from '../src/rules/rule41';
import { rule42 } from '../src/rules/rule42';
import { rule43 } from '../src/rules/rule43';
import { rule44 } from '../src/rules/rule44';
import { rule45 } from '../src/rules/rule45';
import { rule46 } from '../src/rules/rule46';
import { rule47 } from '../src/rules/rule47';
import { rule48 } from '../src/rules/rule48';
import { rule49 } from '../src/rules/rule49';
import { ctxOf, fakeProvider, NOW, ruleConfig } from './helpers';

const run = (rule: { run: (c: never, k: never) => Promise<boolean | RuleOutcome> }, ctx: unknown, cfg: unknown) => rule.run(ctx as never, cfg as never);
const pre = (rule: { precondition?: (c: never, k: never) => Promise<boolean> }, ctx: unknown, cfg: unknown) => rule.precondition!(ctx as never, cfg as never);
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

/** A `fetch` that answers the npm registry with `doc` and counts the calls. */
const registry = (doc: unknown, status = 200) => {
  const calls: string[] = [];
  const fetch = (async (url: string) => {
    calls.push(String(url));
    return new Response(JSON.stringify(doc), { status });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
};
const packument = (over: Record<string, unknown> = {}, version: Record<string, unknown> = {}) => ({
  repository: 'github:o/r', 'dist-tags': { latest: '1.0.0' }, time: { '1.0.0': ago(30) }, versions: { '1.0.0': { license: 'MIT', ...version } }, ...over,
});
const npmCtx = (doc: unknown, project = {}, status = 200) => {
  const r = registry(doc, status);
  return { ctx: ctxOf(fakeProvider({}, project), { fetch: r.fetch }, { npmPackage: 'p' }), calls: r.calls };
};

describe('rule41 license present', () => {
  const file = (path: string, size: number) => async (p: string) => (p === path ? { name: path, path, type: 'file' as const, size } : null);
  it('passes for any recognized license without asking for files', async () => {
    const asked: string[] = [];
    const p = fakeProvider({ getFile: async (path) => (asked.push(path), null) }, { license: 'CC-BY-4.0' });
    expect(await run(rule41, ctxOf(p), ruleConfig('rule41'))).toBe(true);
    expect(asked).toEqual([]);
  });
  it('accepts a license file or a REUSE LICENSES folder when the platform recognizes none', async () => {
    const none = { license: undefined };
    expect(await run(rule41, ctxOf(fakeProvider({ getFile: file('COPYING', 10) }, none)), ruleConfig('rule41'))).toBe(true);
    expect(await run(rule41, ctxOf(fakeProvider({ getFile: file('LICENSE', 0) }, none)), ruleConfig('rule41'))).toBe(false);
    const reuse = fakeProvider({ listDir: async (d) => (d === 'LICENSES' ? [{ name: 'CC-BY-4.0.txt', path: 'LICENSES/CC-BY-4.0.txt', type: 'file' as const, size: 0 }] : []) }, none);
    expect(await run(rule41, ctxOf(reuse), ruleConfig('rule41'))).toBe(true);
    expect(await run(rule41, ctxOf(reuse), ruleConfig('rule41', { acceptLicenseFiles: false }))).toBe(false);
    expect(await run(rule41, ctxOf(fakeProvider({}, none)), ruleConfig('rule41'))).toBe(false);
  });
});

describe('rule42 changelog', () => {
  const release = (publishedAt: string, hasNotes: boolean): Release => ({ name: publishedAt, prerelease: false, publishedAt, hasNotes });
  it('accepts notes of the newest release without asking for files', async () => {
    const asked: string[] = [];
    const p = fakeProvider({ listReleases: async () => [release('2025-01-01', false), release('2026-01-01', true)], getFile: async (path) => (asked.push(path), null) });
    expect(await run(rule42, ctxOf(p), ruleConfig('rule42'))).toBe(true);
    expect(asked).toEqual([]);
    const older = fakeProvider({ listReleases: async () => [release('2026-01-01', false), release('2025-01-01', true)] });
    expect(await run(rule42, ctxOf(older), ruleConfig('rule42'))).toBe(false);
  });
  it('finds a non-empty changelog file in the search paths', async () => {
    const file = (path: string, size: number) => async (p: string) => (p === path ? { name: path.split('/').pop()!, path, type: 'file' as const, size } : null);
    expect(await run(rule42, ctxOf(fakeProvider({ getFile: file('docs/HISTORY.md', 5) })), ruleConfig('rule42'))).toBe(true);
    expect(await run(rule42, ctxOf(fakeProvider({ getFile: file('CHANGELOG.md', 0) })), ruleConfig('rule42'))).toBe(false);
    const notes = fakeProvider({ listReleases: async () => [release('2026-01-01', true)] });
    expect(await run(rule42, ctxOf(notes), ruleConfig('rule42', { acceptReleaseNotes: false }))).toBe(false);
  });
});

describe('rule43 package maintained', () => {
  it('needs a recent, not deprecated latest version', async () => {
    expect(await run(rule43, npmCtx(packument()).ctx, ruleConfig('rule43'))).toBe(true);
    expect(await run(rule43, npmCtx(packument({ time: { '1.0.0': ago(800) } })).ctx, ruleConfig('rule43'))).toBe(false);
    expect(await run(rule43, npmCtx(packument({ time: { '1.0.0': ago(800) } })).ctx, ruleConfig('rule43', { maxAgeDays: 1000 }))).toBe(true);
    expect(await run(rule43, npmCtx(packument({}, { deprecated: 'use other' })).ctx, ruleConfig('rule43'))).toBe(false);
  });
  it('maps 404 to false, other errors and a missing date to not determinable', async () => {
    expect(await run(rule43, npmCtx({}, {}, 404).ctx, ruleConfig('rule43'))).toBe(false);
    await expect(run(rule43, npmCtx({}, {}, 500).ctx, ruleConfig('rule43'))).rejects.toBeInstanceOf(NotDeterminableError);
    await expect(run(rule43, npmCtx(packument({ time: {} })).ctx, ruleConfig('rule43'))).rejects.toBeInstanceOf(NotDeterminableError);
  });
  it('is skipped without a package unless onMissingPackage is fail', async () => {
    const ctx = ctxOf(fakeProvider());
    expect(await pre(rule43, ctx, ruleConfig('rule43'))).toBe(false);
    expect(await pre(rule43, ctx, ruleConfig('rule43', { onMissingPackage: 'fail' }))).toBe(true);
    expect(await run(rule43, ctx, ruleConfig('rule43', { onMissingPackage: 'fail' }))).toBe(false);
  });
});

describe('rule44 bus factor', () => {
  const people = (...c: [number, boolean?][]) => async () => c.map(([contributions, isBot = false], i) => ({ name: `p${i}`, isBot, contributions }));
  it('limits the share of the top contributor, bots excluded', async () => {
    expect(await run(rule44, ctxOf(fakeProvider({ listContributors: people([80], [20]) })), ruleConfig('rule44'))).toBe(true);
    expect(await run(rule44, ctxOf(fakeProvider({ listContributors: people([81], [19]) })), ruleConfig('rule44'))).toBe(false);
    expect(await run(rule44, ctxOf(fakeProvider({ listContributors: people([10], [500, true]) })), ruleConfig('rule44'))).toBe(false);
    expect(await run(rule44, ctxOf(fakeProvider({ listContributors: people([10], [500, true], [10]) })), ruleConfig('rule44', { excludeBots: true }))).toBe(true);
    expect(await run(rule44, ctxOf(fakeProvider({ listContributors: people([10], [90, true]) })), ruleConfig('rule44', { excludeBots: false }))).toBe(false);
  });
  it('fails without commits', async () => {
    expect(await run(rule44, ctxOf(fakeProvider()), ruleConfig('rule44'))).toBe(false);
    expect(await run(rule44, ctxOf(fakeProvider({ listContributors: people([0]) })), ruleConfig('rule44'))).toBe(false);
  });
});

describe('rule45 organization / rule46 not a fork', () => {
  it('reads the owner type and the fork flag', async () => {
    expect(await run(rule45, ctxOf(fakeProvider({}, { ownerIsOrg: true })), ruleConfig('rule45'))).toBe(true);
    expect(await run(rule45, ctxOf(fakeProvider({}, { ownerIsOrg: false })), ruleConfig('rule45'))).toBe(false);
    expect(await run(rule46, ctxOf(fakeProvider({}, { isFork: false })), ruleConfig('rule46'))).toBe(true);
    expect(await run(rule46, ctxOf(fakeProvider({}, { isFork: true })), ruleConfig('rule46'))).toBe(false);
  });
});

describe('rule47 documentation', () => {
  const entry = { name: 'index.md', path: 'doc/index.md', type: 'file' as const, size: 1 };
  it('accepts a non-empty docs folder', async () => {
    expect(await run(rule47, ctxOf(fakeProvider({ listDir: async (d) => (d === 'doc' ? [entry] : []) })), ruleConfig('rule47'))).toBe(true);
  });
  it('accepts a homepage or a Pages site unless acceptWebsite is off', async () => {
    expect(await run(rule47, ctxOf(fakeProvider({}, { homepage: 'https://x.example' })), ruleConfig('rule47'))).toBe(true);
    expect(await run(rule47, ctxOf(fakeProvider({}, { homepage: ' ' })), ruleConfig('rule47'))).toBe(false);
    const pages = fakeProvider({ getPagesUrl: async () => ({ url: 'https://o.github.io/r', ready: true }) });
    expect(await run(rule47, ctxOf(pages), ruleConfig('rule47'))).toBe(true);
    expect(await run(rule47, ctxOf(pages), ruleConfig('rule47', { acceptWebsite: false }))).toBe(false);
  });
  it('accepts a long README for guidance projects only', async () => {
    const readme = fakeProvider({ getReadmeText: async () => `  ${'x'.repeat(2000)}  ` });
    expect(await run(rule47, ctxOf(readme, {}, { projectType: 'guidance' }), ruleConfig('rule47'))).toBe(true);
    expect(await run(rule47, ctxOf(readme, {}, { projectType: 'tooling' }), ruleConfig('rule47'))).toBe(false);
    expect(await run(rule47, ctxOf(readme, {}, { projectType: 'guidance' }), ruleConfig('rule47', { guidanceReadmeMinLength: 2001 }))).toBe(false);
    expect(await run(rule47, ctxOf(readme, {}, { projectType: 'guidance' }), ruleConfig('rule47', { guidanceReadmeMinLength: 0 }))).toBe(false);
    expect(await run(rule47, ctxOf(fakeProvider(), {}, { projectType: 'guidance' }), ruleConfig('rule47'))).toBe(false);
  });
});

describe('rule48 npm license matches', () => {
  it('compares the licenses case-insensitively', async () => {
    expect(await run(rule48, npmCtx(packument({}, { license: 'mit' }), { license: 'MIT' }).ctx, ruleConfig('rule48'))).toBe(true);
    expect(await run(rule48, npmCtx(packument({}, { license: 'ISC' }), { license: 'MIT' }).ctx, ruleConfig('rule48'))).toBe(false);
    expect(await run(rule48, npmCtx(packument({}, { license: undefined }), { license: 'MIT' }).ctx, ruleConfig('rule48'))).toBe(false);
    expect(await run(rule48, npmCtx(packument(), { license: undefined }).ctx, ruleConfig('rule48'))).toBe(false);
    expect(await run(rule48, npmCtx({}, {}, 404).ctx, ruleConfig('rule48'))).toBe(false);
  });
  it('is skipped without a package and fails with onMissingPackage fail', async () => {
    const ctx = ctxOf(fakeProvider());
    expect(await pre(rule48, ctx, ruleConfig('rule48'))).toBe(false);
    expect(await run(rule48, ctx, ruleConfig('rule48'))).toBe(false);
  });
});

describe('shared npm registry document', () => {
  it('is loaded once for rule17, rule43 and rule48, and again after a failure', async () => {
    const { ctx, calls } = npmCtx(packument(), { license: 'MIT' });
    await run(rule43, ctx, ruleConfig('rule43'));
    await run(rule48, ctx, ruleConfig('rule48'));
    await run(rule17, ctx, ruleConfig('rule17')).catch(() => undefined);
    expect(calls.filter((u) => u.startsWith('https://registry.npmjs.org/'))).toHaveLength(1);
    let status = 503;
    const flaky = ctxOf(fakeProvider(), { fetch: (async () => new Response(JSON.stringify(packument()), { status })) as unknown as typeof fetch }, { npmPackage: 'p' });
    await expect(run(rule43, flaky, ruleConfig('rule43'))).rejects.toBeInstanceOf(NotDeterminableError);
    status = 200;
    expect(await run(rule43, flaky, ruleConfig('rule43'))).toBe(true);
  });
});

describe('rule49 merged feature branches', () => {
  const merged = (humans: number, bots: number, oldOnes = 0) => {
    const seen: string[] = [];
    const list = [
      ...Array.from({ length: humans }, (_, i) => ({ mergedAt: ago(i + 1), author: `dev${i}`, bot: false })),
      ...Array.from({ length: bots }, (_, i) => ({ mergedAt: ago(i + 1), author: 'dependabot', bot: true })),
      ...Array.from({ length: oldOnes }, (_, i) => ({ mergedAt: ago(400 + i), author: 'old', bot: false })),
    ];
    const provider = fakeProvider({ listMergedChangeRequestAuthors: async (since) => { seen.push(since); return list.filter((m) => m.mergedAt >= since); } });
    return { provider, seen };
  };
  it('needs 5 merged requests of people in 365 days by default', async () => {
    expect(await run(rule49, ctxOf(merged(5, 0).provider), ruleConfig('rule49'))).toBe(true);
    expect(await run(rule49, ctxOf(merged(4, 3, 3).provider), ruleConfig('rule49'))).toBe(false);
    const m = merged(1, 0);
    await run(rule49, ctxOf(m.provider), { ...ruleConfig('rule49'), config: {} });
    expect(m.seen).toEqual([ago(365)]);
  });
  it('counts bots with excludeBots false and honors min and days', async () => {
    expect(await run(rule49, ctxOf(merged(4, 1).provider), ruleConfig('rule49', { excludeBots: false }))).toBe(true);
    expect(await run(rule49, ctxOf(merged(2, 0).provider), ruleConfig('rule49', { min: 2 }))).toBe(true);
    expect(await run(rule49, ctxOf(merged(3, 0, 3).provider), ruleConfig('rule49', { days: 500 }))).toBe(true);
  });
});
