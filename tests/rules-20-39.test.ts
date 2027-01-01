// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { RuleOutcome } from '../src/core/types';
import { describe, expect, it } from 'vitest';
import { HttpError, NotDeterminableError } from '../src/core/errors';
import { countSeverities, cvss3Score } from '../src/providers/osv';
import { combineChecks } from '../src/rules/checks';
import { rule20 } from '../src/rules/rule20';
import { rule21 } from '../src/rules/rule21';
import { rule22 } from '../src/rules/rule22';
import { rule23 } from '../src/rules/rule23';
import { rule24 } from '../src/rules/rule24';
import { rule25 } from '../src/rules/rule25';
import { monthsBefore, rule26 } from '../src/rules/rule26';
import { rule27 } from '../src/rules/rule27';
import { rule28 } from '../src/rules/rule28';
import { rule29 } from '../src/rules/rule29';
import { rule30 } from '../src/rules/rule30';
import { rule31 } from '../src/rules/rule31';
import { rule32 } from '../src/rules/rule32';
import { rule33 } from '../src/rules/rule33';
import { rule34 } from '../src/rules/rule34';
import { rule35 } from '../src/rules/rule35';
import { rule36 } from '../src/rules/rule36';
import { rule37 } from '../src/rules/rule37';
import { rule38 } from '../src/rules/rule38';
import { rule39 } from '../src/rules/rule39';
import { ctxOf, fakeProvider, NOW, ruleConfig } from './helpers';

const run = (rule: { run: (c: never, k: never) => Promise<boolean | RuleOutcome> }, ctx: unknown, cfg: unknown) => rule.run(ctx as never, cfg as never);
const pre = (rule: { precondition?: (c: never, k: never) => Promise<boolean> }, ctx: unknown, cfg: unknown) => rule.precondition!(ctx as never, cfg as never);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe('rule20 CI', () => {
  const runs = (...s: [string, number][]) => async () => s.map(([status, d]) => ({ status, createdAt: ago(d) })) as never;
  it('needs a config and successful recent runs', async () => {
    expect(await run(rule20, ctxOf(fakeProvider()), ruleConfig('rule20'))).toBe(false);
    const ok = fakeProvider({ hasCiConfig: async () => true, listCiRuns: runs(['success', 1]) });
    expect(await run(rule20, ctxOf(ok), ruleConfig('rule20'))).toBe(true);
    const failed = fakeProvider({ hasCiConfig: async () => true, listCiRuns: runs(['failed', 1], ['success', 2]) });
    expect(await run(rule20, ctxOf(failed), ruleConfig('rule20'))).toBe(false);
    expect(await run(rule20, ctxOf(failed), ruleConfig('rule20', { runsToCheck: 2, minSuccessRate: 50 }))).toBe(true);
  });
  it('reference config: at least 60 % of the last 6 runs succeed', async () => {
    const mix = (ok: number) => fakeProvider({ hasCiConfig: async () => true, listCiRuns: runs(...Array.from({ length: 6 }, (_, i): [string, number] => [i < ok ? 'success' : 'failed', i + 1])) });
    expect(await run(rule20, ctxOf(mix(4)), ruleConfig('rule20'))).toBe(true);
    expect(await run(rule20, ctxOf(mix(3)), ruleConfig('rule20'))).toBe(false);
  });
  it('ignores ignored/running/too old runs, and fails without runs', async () => {
    const p = fakeProvider({ hasCiConfig: async () => true, listCiRuns: runs(['ignored', 1], ['running', 1], ['failed', 200], ['success', 3]) });
    expect(await run(rule20, ctxOf(p), ruleConfig('rule20'))).toBe(true);
    const none = fakeProvider({ hasCiConfig: async () => true, listCiRuns: runs(['failed', 200]) });
    expect(await run(rule20, ctxOf(none), ruleConfig('rule20'))).toBe(false);
  });
});

describe('rule21 PR checks', () => {
  const prs = (...c: string[]) => fakeProvider({ listMergedChangeRequests: async () => c.map((checks) => ({ mergedAt: ago(1), checks })) as never });
  it('computes the share of passed PRs', async () => {
    expect(await run(rule21, ctxOf(prs('passed', 'passed')), ruleConfig('rule21'))).toBe(true);
    expect(await run(rule21, ctxOf(prs('passed', 'none')), ruleConfig('rule21'))).toBe(false);
    expect(await run(rule21, ctxOf(prs('passed', 'failed')), ruleConfig('rule21', { minPassedPercentage: 50 }))).toBe(true);
  });
  it('accepts 3 of 5 checked PRs by default (60 %)', async () => {
    expect(await run(rule21, ctxOf(prs('passed', 'passed', 'passed', 'failed', 'none')), ruleConfig('rule21'))).toBe(true);
    expect(await run(rule21, ctxOf(prs('passed', 'passed', 'failed', 'failed', 'none')), ruleConfig('rule21'))).toBe(false);
    expect(await run(rule21, ctxOf(prs('passed', 'passed', 'failed', 'failed', 'none')), { ...ruleConfig('rule21'), config: {} })).toBe(false);
  });
  it('honors onNoPullRequests', async () => {
    expect(await run(rule21, ctxOf(prs()), ruleConfig('rule21'))).toBe(false);
    expect(await run(rule21, ctxOf(prs()), ruleConfig('rule21', { onNoPullRequests: 'pass' }))).toBe(true);
  });
});

describe('combineChecks / rule22 / rule39', () => {
  it('any: positive wins, unknown only matters if nothing positive', async () => {
    const e = (map: Record<string, boolean | number>) => async (c: string) => {
      const v = map[c];
      if (typeof v === 'number') throw new HttpError(v);
      return v!;
    };
    expect(await combineChecks(['a', 'b'], 'any', e({ a: 403, b: true }))).toBe(true);
    await expect(combineChecks(['a', 'b'], 'any', e({ a: 403, b: false }))).rejects.toBeInstanceOf(NotDeterminableError);
    expect(await combineChecks(['a', 'b'], 'any', e({ a: 404, b: false }))).toBe(false);
  });
  it('all: needs every check and propagates unknown', async () => {
    expect(await combineChecks(['a', 'b'], 'all', async () => true)).toBe(true);
    expect(await combineChecks(['a', 'b'], 'all', async (c) => c === 'a')).toBe(false);
    await expect(combineChecks(['a'], 'all', async () => { throw new HttpError(500); })).rejects.toBeInstanceOf(NotDeterminableError);
    await expect(combineChecks(['a'], 'all', async () => { throw new TypeError('x'); })).rejects.toBeInstanceOf(TypeError);
  });
  it('rule22 precondition: GitHub needs admin, GitLab always', async () => {
    expect(await pre(rule22, ctxOf(fakeProvider({}, { isAdmin: false })), ruleConfig('rule22'))).toBe(false);
    expect(await pre(rule22, ctxOf(fakeProvider({}, { isAdmin: true })), ruleConfig('rule22'))).toBe(true);
    expect(await pre(rule22, ctxOf(fakeProvider({}, {}, 'gitlab')), ruleConfig('rule22'))).toBe(true);
  });
  it('rule22 evaluates dependency alerts and secret scanning', async () => {
    const p = fakeProvider({ isDependencyAlertsEnabled: async () => false, isSecretScanningEnabled: async () => true });
    expect(await run(rule22, ctxOf(p), ruleConfig('rule22'))).toBe(true);
    expect(await run(rule22, ctxOf(p), ruleConfig('rule22', { mode: 'all' }))).toBe(false);
    await expect(run(rule22, ctxOf(p), ruleConfig('rule22', { checks: ['bogus'] }))).rejects.toBeInstanceOf(NotDeterminableError);
  });
  it('rule39 finds update configs and code scanning', async () => {
    const files = fakeProvider({ getFile: async (p) => (p === '.github/dependabot.yml' ? { name: 'dependabot.yml', path: p, type: 'file', size: 3 } : null) });
    expect(await run(rule39, ctxOf(files), ruleConfig('rule39'))).toBe(true);
    expect(await run(rule39, ctxOf(files), ruleConfig('rule39', { mode: 'all' }))).toBe(false);
    const gl = fakeProvider({ getFile: async (p) => (p === '.gitlab/renovate.json' ? { name: 'renovate.json', path: p, type: 'file', size: 3 } : null), hasCodeScanning: async () => true }, {}, 'gitlab');
    expect(await run(rule39, ctxOf(gl), ruleConfig('rule39', { mode: 'all' }))).toBe(true);
    expect(await run(rule39, ctxOf(fakeProvider()), ruleConfig('rule39'))).toBe(false);
    await expect(run(rule39, ctxOf(fakeProvider()), ruleConfig('rule39', { checks: ['x'] }))).rejects.toBeInstanceOf(NotDeterminableError);
  });
});

describe('rule23 boards / rule24 health', () => {
  it('counts boards', async () => {
    expect(await run(rule23, ctxOf(fakeProvider({ countBoards: async () => 1 })), ruleConfig('rule23'))).toBe(true);
    expect(await run(rule23, ctxOf(fakeProvider()), ruleConfig('rule23'))).toBe(false);
  });
  it('rule24 needs 100 percent by default', async () => {
    const h = (pct: unknown) => fakeProvider({ getCommunityHealth: async () => ({ healthPercentage: pct, files: {} }) as never });
    expect(await run(rule24, ctxOf(h(100)), ruleConfig('rule24'))).toBe(true);
    expect(await run(rule24, ctxOf(h(99)), ruleConfig('rule24'))).toBe(false);
    await expect(run(rule24, ctxOf(h('x')), ruleConfig('rule24'))).rejects.toBeInstanceOf(NotDeterminableError);
  });
});

describe('rule25 issue templates', () => {
  const entry = (name: string, size = 5) => ({ name, path: name, type: 'file' as const, size });
  it('GitHub counts templates, ignores config.yml and empty files', async () => {
    const p = fakeProvider({ listDir: async () => [entry('bug.md'), entry('config.yml'), entry('feature.yaml'), entry('empty.md', 0), entry('x.txt')] });
    expect(await run(rule25, ctxOf(p), ruleConfig('rule25', { minTemplates: 2 }))).toBe(true);
    expect(await run(rule25, ctxOf(p), ruleConfig('rule25', { minTemplates: 3, includeOrgDefaults: false }))).toBe(false);
  });
  it('GitHub accepts a single ISSUE_TEMPLATE.md and org defaults', async () => {
    const single = fakeProvider({ getFile: async (p) => (p === 'docs/ISSUE_TEMPLATE.md' ? entry('ISSUE_TEMPLATE.md') : null) });
    expect(await run(rule25, ctxOf(single), ruleConfig('rule25'))).toBe(true);
    const org = fakeProvider({ getCommunityHealth: async () => ({ healthPercentage: 1, files: { issue_template: true } }) as never });
    expect(await run(rule25, ctxOf(org), ruleConfig('rule25'))).toBe(true);
    expect(await run(rule25, ctxOf(org), ruleConfig('rule25', { includeOrgDefaults: false }))).toBe(false);
  });
  it('GitLab counts .md files only', async () => {
    const p = fakeProvider({ listDir: async () => [entry('a.md', 0), entry('b.yml')] }, {}, 'gitlab');
    expect(await run(rule25, ctxOf(p), ruleConfig('rule25'))).toBe(true);
    expect(await run(rule25, ctxOf(p), ruleConfig('rule25', { minTemplates: 2 }))).toBe(false);
  });
});

describe('rule26 old issues / rule37 closure / rule32 response time', () => {
  it('rule26 computes the handled share and months in UTC', async () => {
    let args: string[] = [];
    const p = fakeProvider({ countOldIssues: async (a, b) => ((args = [a, b]), { handled: 3, unhandled: 3 }) });
    expect(await run(rule26, ctxOf(p), ruleConfig('rule26'))).toBe(true);
    expect(await run(rule26, ctxOf(p), ruleConfig('rule26', { minHandledPercentage: 60 }))).toBe(false);
    expect(args[0]!.startsWith('2024-12-01')).toBe(true);
    // A day the month does not have becomes its last day.
    expect(monthsBefore(new Date('2026-03-31T00:00:00Z'), 1).toISOString()).toBe('2026-02-28T00:00:00.000Z');
    expect(monthsBefore(new Date('2026-08-31T00:00:00Z'), 18).toISOString()).toBe('2025-02-28T00:00:00.000Z');
  });
  it('rule26 handles no old issues and disabled issues', async () => {
    expect(await run(rule26, ctxOf(fakeProvider()), ruleConfig('rule26'))).toBe(true);
    expect(await run(rule26, ctxOf(fakeProvider()), ruleConfig('rule26', { onNoOldIssues: 'fail' }))).toBe(false);
    expect(await run(rule26, ctxOf(fakeProvider({}, { issuesEnabled: false })), ruleConfig('rule26'))).toBe(true);
  });
  it('rule37 computes the closed share', async () => {
    const p = (total: number, closed: number) => fakeProvider({ countIssueClosure: async () => ({ total, closed }) });
    expect(await run(rule37, ctxOf(p(10, 6)), ruleConfig('rule37'))).toBe(true);
    expect(await run(rule37, ctxOf(p(10, 5)), ruleConfig('rule37'))).toBe(false);
    expect(await run(rule37, ctxOf(p(0, 0)), ruleConfig('rule37'))).toBe(true);
    expect(await run(rule37, ctxOf(p(0, 0)), ruleConfig('rule37', { onNoIssues: 'fail' }))).toBe(false);
    expect(await run(rule37, ctxOf(fakeProvider({}, { issuesEnabled: false })), ruleConfig('rule37'))).toBe(true);
  });
  it('rule32 counts responses within responseDays and skips fresh issues', async () => {
    const issues = [
      { createdAt: ago(30), firstResponseAt: ago(29) },
      { createdAt: ago(30), firstResponseAt: ago(10) },
      { createdAt: ago(30) },
      { createdAt: ago(1) },
    ];
    const p = fakeProvider({ getIssueResponses: async () => issues });
    expect(await run(rule32, ctxOf(p), ruleConfig('rule32', { minRespondedPercentage: 33 }))).toBe(true);
    expect(await run(rule32, ctxOf(p), ruleConfig('rule32'))).toBe(false);
    expect(await run(rule32, ctxOf(fakeProvider()), ruleConfig('rule32'))).toBe(true);
    expect(await run(rule32, ctxOf(fakeProvider()), ruleConfig('rule32', { onNoIssues: 'fail' }))).toBe(false);
    expect(await run(rule32, ctxOf(fakeProvider({}, { issuesEnabled: false })), ruleConfig('rule32'))).toBe(true);
  });
  it('rule32 passes excludeTeam and, on GitHub, the active maintainers and merged PR authors to the provider', async () => {
    const seen: unknown[] = [];
    const p = fakeProvider({
      getActiveMaintainers: async () => ['dev'],
      listMergedChangeRequestAuthors: async () => [
        { mergedAt: ago(1), author: 'writer', bot: false },
        { mergedAt: ago(2), author: 'dev', bot: false },
        { mergedAt: ago(3), author: 'dependabot', bot: true },
        { mergedAt: ago(4), bot: false },
      ],
      getIssueResponses: async (_s, _l, o) => { seen.push(o); return []; },
    });
    await run(rule32, ctxOf(p), ruleConfig('rule32'));
    await run(rule32, ctxOf(p), ruleConfig('rule32', { excludeTeam: false }));
    await run(rule32, ctxOf({ ...p, platform: 'gitlab' as const }), ruleConfig('rule32'));
    expect(seen).toEqual([{ excludeTeam: true, maintainers: ['dev', 'writer'] }, { excludeTeam: false, maintainers: ['dev', 'writer'] }, { excludeTeam: true, maintainers: [] }]);
  });
});

describe('vulnerabilities rule27/28', () => {
  const vector = (c: string) => `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:${c}/I:${c}/A:${c}`;
  const osvFetch = (vulns: unknown[]) =>
    (async (url: string) => (String(url).includes('registry.npmjs.org') ? json({ 'dist-tags': { latest: '1.0.0' }, versions: { '1.0.0': {} } }) : json({ vulns }))) as unknown as typeof fetch;
  it('computes CVSS v3 scores', () => {
    expect(cvss3Score(vector('H'))).toBe(9.8);
    expect(cvss3Score('CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N')).toBe(6.1);
    expect(cvss3Score('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H')).toBe(10);
    expect(cvss3Score('CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:N/I:N/A:N')).toBe(0);
    expect(cvss3Score('CVSS:3.1/AV:L/AC:H/PR:H/UI:R/S:C/C:L/I:N/A:N')).toBeCloseTo(2.0, 0);
    expect(cvss3Score('CVSS:2.0/AV:N')).toBeUndefined();
    expect(cvss3Score('CVSS:3.1/AV:X/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')).toBeUndefined();
  });
  it('classifies OSV entries, ignores withdrawn, falls back to labels', () => {
    const v = (score: string) => ({ severity: [{ type: 'CVSS_V3', score }] });
    const counts = countSeverities([
      v(vector('H')), v('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N'), { ...v(vector('H')), withdrawn: 'x' },
      { database_specific: { severity: 'CRITICAL' } }, { database_specific: { severity: 'HIGH' } }, { database_specific: { severity: 'LOW' } }, {},
    ]);
    expect(counts).toEqual({ critical: 2, high: 2, unrated: 1 });
  });
  it('rule27/28 use OSV and alerts and skip without sources', async () => {
    const vulns = [{ severity: [{ type: 'CVSS_V3', score: vector('H') }] }, { database_specific: { severity: 'HIGH' } }];
    const ctx = ctxOf(fakeProvider({ getAlertCounts: async () => ({ critical: 0, high: 5 }) }), { fetch: osvFetch(vulns) }, { npmPackage: 'p' });
    expect(await pre(rule27, ctx, ruleConfig('rule27'))).toBe(true);
    expect(await run(rule27, ctx, ruleConfig('rule27'))).toBe(false);
    expect(await run(rule27, ctx, ruleConfig('rule27', { maxCritical: 1 }))).toBe(true);
    expect(await run(rule28, ctx, ruleConfig('rule28'))).toBe(false); // alerts: 5 high > 3
    const clean = ctxOf(fakeProvider(), { fetch: osvFetch([]) }, { npmPackage: 'p' });
    expect(await run(rule28, clean, ruleConfig('rule28'))).toBe(true);
    const none = ctxOf(fakeProvider());
    expect(await pre(rule27, none, ruleConfig('rule27'))).toBe(false);
    expect(await pre(rule28, none, ruleConfig('rule28'))).toBe(false);
  });
  it('asks npm and OSV again after a temporary error, and only once after a success', async () => {
    let requests = 0;
    const ok = osvFetch([]);
    const flaky = (async (url: string) => (++requests === 1 ? new Response('', { status: 503 }) : ok(url))) as unknown as typeof fetch;
    const ctx = ctxOf(fakeProvider(), { fetch: flaky }, { npmPackage: 'p' });
    const cfg = ruleConfig('rule27', { sources: ['osv'] });
    await expect(run(rule27, ctx, cfg)).rejects.toBeInstanceOf(NotDeterminableError);
    expect(await run(rule27, ctx, cfg)).toBe(true);
    expect(await run(rule28, ctx, ruleConfig('rule28', { sources: ['osv'] }))).toBe(true);
    expect(requests).toBe(3);
  });
  it('treats OSV outages as not determinable and 404 as unavailable', async () => {
    const down = (async () => new Response('', { status: 503 })) as unknown as typeof fetch;
    await expect(pre(rule27, ctxOf(fakeProvider(), { fetch: down }, { npmPackage: 'p1' }), ruleConfig('rule27', { sources: ['osv'] }))).rejects.toBeInstanceOf(NotDeterminableError);
    const missing = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    expect(await pre(rule27, ctxOf(fakeProvider(), { fetch: missing }, { npmPackage: 'p2' }), ruleConfig('rule27', { sources: ['osv'] }))).toBe(false);
  });
});

describe('rule29 maintainers / rule31 cadence / rule38 activity', () => {
  it('rule29 counts distinct people', async () => {
    const p = fakeProvider({ getActiveMaintainers: async () => ['a', 'b', 'a'] });
    expect(await run(rule29, ctxOf(p), ruleConfig('rule29'))).toBe(true);
    expect(await run(rule29, ctxOf(p), ruleConfig('rule29', { min: 3 }))).toEqual({
      result: false, reason: { text: '2 of 3 needed active maintainers in 180 days: a, b', key: 'maintainersNamed', params: { found: 2, min: 3, days: 180, names: 'a, b' } },
    });
  });
  it('rule29 asks for as many people as it needs and never stores e-mail addresses', async () => {
    const asked: unknown[] = [];
    const p = fakeProvider({ getActiveMaintainers: async (_since, bots, enough) => { asked.push(bots, enough); return ['bob@x.org']; } });
    const reason = { text: '1 of 2 needed active maintainers in 180 days', key: 'maintainers', params: { found: 1, min: 2, days: 180 } };
    expect(await run(rule29, ctxOf(p), ruleConfig('rule29'))).toEqual({ result: false, reason });
    expect(asked).toEqual([true, 2]);
    expect(await run(rule29, ctxOf(fakeProvider()), ruleConfig('rule29'))).toMatchObject({ result: false, reason: { key: 'maintainers', params: { found: 0 } } });
  });
  it('rule31 counts releases published in the window', async () => {
    const rel = async () => [{ name: 'a', prerelease: false, publishedAt: ago(10) }, { name: 'b', prerelease: true, publishedAt: ago(20) }, { name: 'c', prerelease: false, publishedAt: ago(400) }, { name: 'd', prerelease: false }].map((r) => ({ ...r, hasNotes: false }));
    const p = fakeProvider({ listReleases: rel });
    expect(await run(rule31, ctxOf(p), ruleConfig('rule31'))).toBe(false);
    expect(await run(rule31, ctxOf(p), ruleConfig('rule31', { includePrereleases: true }))).toBe(true);
  });
  it('rule31 also counts npm versions of the package, without adding them to the releases', async () => {
    const npm = (time: Record<string, string>, status = 200) => (async () => new Response(JSON.stringify({ time, versions: Object.fromEntries(Object.keys(time).map((v) => [v, {}])) }), { status })) as unknown as typeof fetch;
    const one = fakeProvider({ listReleases: async () => [{ name: 'a', prerelease: false, publishedAt: ago(10), hasNotes: false }] });
    const twoOnNpm = npm({ '1.0.0': ago(30), '1.1.0': ago(60), '2.0.0-rc.1': ago(5) });
    expect(await run(rule31, ctxOf(fakeProvider(), { fetch: twoOnNpm }, { npmPackage: 'pkg' }), ruleConfig('rule31'))).toBe(true);
    expect(await run(rule31, ctxOf(one, { fetch: npm({ '1.0.0': ago(30), '0.9.0': ago(500) }) }, { npmPackage: 'pkg' }), ruleConfig('rule31'))).toBe(false);
    expect(await run(rule31, ctxOf(fakeProvider(), { fetch: twoOnNpm }, { npmPackage: 'pkg' }), ruleConfig('rule31', { includeNpmVersions: false }))).toBe(false);
    expect(await run(rule31, ctxOf(fakeProvider(), { fetch: npm({}, 404) }, { npmPackage: 'pkg' }), ruleConfig('rule31'))).toBe(false);
    await expect(run(rule31, ctxOf(fakeProvider(), { fetch: npm({}, 503) }, { npmPackage: 'pkg' }), ruleConfig('rule31'))).rejects.toBeInstanceOf(NotDeterminableError);
  });
  it('rule31 is not determinable if the releases read do not cover the window', async () => {
    const capped = (...days: number[]) => fakeProvider({ releasesCapped: async () => true, listReleases: async () => days.map((d) => ({ name: 'a', prerelease: true, publishedAt: ago(d), hasNotes: false })) });
    await expect(run(rule31, ctxOf(capped(1, 2)), ruleConfig('rule31'))).rejects.toBeInstanceOf(NotDeterminableError);
    await expect(run(rule31, ctxOf(capped()), ruleConfig('rule31'))).rejects.toBeInstanceOf(NotDeterminableError);
    expect(await run(rule31, ctxOf(capped(1, 400)), ruleConfig('rule31'))).toBe(false);
    expect(await run(rule31, ctxOf(capped(1, 2)), ruleConfig('rule31', { includePrereleases: true }))).toBe(true);
  });
  it('rule38 checks the commit date, empty repos and bots', async () => {
    expect(await run(rule38, ctxOf(fakeProvider({ getLastCommitDate: async () => ago(10) })), ruleConfig('rule38'))).toBe(true);
    expect(await run(rule38, ctxOf(fakeProvider({ getLastCommitDate: async () => ago(100) })), ruleConfig('rule38'))).toBe(false);
    expect(await run(rule38, ctxOf(fakeProvider()), ruleConfig('rule38'))).toBe(false);
    expect(await run(rule38, ctxOf(fakeProvider({ getLastCommitDate: async () => { throw new HttpError(409); } })), ruleConfig('rule38'))).toBe(false);
    await expect(run(rule38, ctxOf(fakeProvider({ getLastCommitDate: async () => { throw new HttpError(500); } })), ruleConfig('rule38'))).rejects.toBeInstanceOf(HttpError);
    let excluded: boolean | undefined;
    await run(rule38, ctxOf(fakeProvider({ getLastCommitDate: async (e) => ((excluded = e), ago(1)) })), ruleConfig('rule38', { excludeBots: true }));
    expect(excluded).toBe(true);
  });
});

describe('rule30 scorecard', () => {
  const sc = (body: unknown, status = 200) => (async () => json(body, status)) as unknown as typeof fetch;
  it('compares the score with minScore', async () => {
    expect(await run(rule30, ctxOf(fakeProvider(), { fetch: sc({ score: 6 }) }), ruleConfig('rule30'))).toBe(true);
    expect(await run(rule30, ctxOf(fakeProvider(), { fetch: sc({ score: 4.9 }) }), ruleConfig('rule30'))).toBe(false);
    await expect(run(rule30, ctxOf(fakeProvider(), { fetch: sc({ score: 11 }) }), ruleConfig('rule30'))).rejects.toBeInstanceOf(NotDeterminableError);
  });
  it('no result: fail or skip', async () => {
    const none = ctxOf(fakeProvider(), { fetch: sc({}, 404) });
    expect(await run(rule30, none, ruleConfig('rule30'))).toBe(false);
    // Reference config skips projects without a published score.
    expect(await pre(rule30, none, ruleConfig('rule30'))).toBe(false);
    expect(await pre(rule30, none, ruleConfig('rule30', { onNoScore: 'fail' }))).toBe(true);
    await expect(run(rule30, ctxOf(fakeProvider(), { fetch: sc({}, 500) }), ruleConfig('rule30'))).rejects.toBeInstanceOf(NotDeterminableError);
  });
});

describe('rule33 dependency freshness', () => {
  const registry = (pkgs: Record<string, { latest: string; deps?: Record<string, string> }>) =>
    (async (url: string) => {
      const name = decodeURIComponent(String(url).split('registry.npmjs.org/')[1]!);
      const p = pkgs[name];
      return p ? json({ 'dist-tags': { latest: p.latest }, versions: { [p.latest]: { dependencies: p.deps ?? {}, devDependencies: { dev: '^1.0.0' } } } }) : json({}, 404);
    }) as unknown as typeof fetch;
  const ctx = (f: typeof fetch) => ctxOf(fakeProvider(), { fetch: f }, { npmPackage: 'root' });
  const pkgs = {
    root: { latest: '1.0.0', deps: { a: '^2.0.0', b: '^1.0.0', c: '^3.1.0', d: 'workspace:*', e: 'git+https://x/y.git', f: '*' } },
    a: { latest: '2.5.0' }, b: { latest: '2.0.0' }, c: { latest: '3.2.0' }, f: { latest: '9.0.0' }, dev: { latest: '1.2.0' },
  };
  it('counts ranges that allow the latest major and skips non-semver ranges', async () => {
    // a ok, b outdated, c ok, f (*) ok => 3 of 4 = 75%
    expect(await run(rule33, ctx(registry(pkgs)), ruleConfig('rule33'))).toBe(false);
    expect(await run(rule33, ctx(registry(pkgs)), ruleConfig('rule33', { minCurrentPercentage: 75 }))).toBe(true);
    expect(await run(rule33, ctx(registry(pkgs)), ruleConfig('rule33', { minCurrentPercentage: 70, maxDependencies: 2 }))).toBe(false); // a ok, b outdated = 50%
    expect(await run(rule33, ctx(registry(pkgs)), ruleConfig('rule33', { minCurrentPercentage: 75, includeDevDependencies: true }))).toBe(true);
  });
  it('passes without dependencies, handles missing package and errors', async () => {
    expect(await run(rule33, ctx(registry({ root: { latest: '1.0.0' } })), ruleConfig('rule33'))).toBe(true);
    expect(await run(rule33, ctx(registry({})), ruleConfig('rule33'))).toBe(false);
    const down = (async () => new Response('', { status: 500 })) as unknown as typeof fetch;
    await expect(run(rule33, ctx(down), ruleConfig('rule33'))).rejects.toBeInstanceOf(NotDeterminableError);
    const noPkg = ctxOf(fakeProvider());
    expect(await pre(rule33, noPkg, ruleConfig('rule33'))).toBe(false);
    expect(await pre(rule33, noPkg, ruleConfig('rule33', { onMissingPackage: 'fail' }))).toBe(true);
    expect(await run(rule33, noPkg, ruleConfig('rule33', { onMissingPackage: 'fail' }))).toBe(false);
  });
});

describe('rule34/35 community files', () => {
  const none = fakeProvider({ getCommunityHealth: async () => ({ healthPercentage: 50, files: { code_of_conduct: true, contributing: false } }) as never });
  it('accept GitHub org defaults only when enabled', async () => {
    expect(await run(rule34, ctxOf(none), ruleConfig('rule34'))).toBe(true);
    expect(await run(rule34, ctxOf(none), ruleConfig('rule34', { includeOrgDefaults: false }))).toBe(false);
    expect(await run(rule35, ctxOf(none), ruleConfig('rule35'))).toBe(false);
  });
  it('accept files and ignore org defaults on GitLab', async () => {
    const file = fakeProvider({ getFile: async (p) => (p === 'CONTRIBUTING.md' ? { name: 'CONTRIBUTING.md', path: p, type: 'file', size: 2 } : null) });
    expect(await run(rule35, ctxOf(file), ruleConfig('rule35'))).toBe(true);
    const gl = fakeProvider({ getCommunityHealth: none.getCommunityHealth }, {}, 'gitlab');
    expect(await run(rule34, ctxOf(gl), ruleConfig('rule34'))).toBe(false);
  });
});

describe('rule36 private vulnerability reporting', () => {
  it('passes when private vulnerability reporting is enabled, GitHub only', async () => {
    expect(await run(rule36, ctxOf(fakeProvider({ isPrivateVulnerabilityReportingEnabled: async () => true })), ruleConfig('rule36'))).toBe(true);
    expect(await run(rule36, ctxOf(fakeProvider()), ruleConfig('rule36'))).toBe(false);
    expect(rule36.platforms).toEqual(['github']);
    expect(ruleConfig('rule36')).toMatchObject({ prio: 3, platforms: ['github'], projectTypes: ['component', 'tooling'] });
  });
});
