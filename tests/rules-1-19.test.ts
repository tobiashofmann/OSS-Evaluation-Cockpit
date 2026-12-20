// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { RuleOutcome } from '../src/core/types';
import { describe, expect, it } from 'vitest';
import { NotDeterminableError } from '../src/core/errors';
import { createBuiltInRegistry } from '../src/rules';
import { rule1 } from '../src/rules/rule1';
import { rule2 } from '../src/rules/rule2';
import { rule3 } from '../src/rules/rule3';
import { rule4 } from '../src/rules/rule4';
import { rule5 } from '../src/rules/rule5';
import { rule6 } from '../src/rules/rule6';
import { rule7 } from '../src/rules/rule7';
import { rule8 } from '../src/rules/rule8';
import { rule9 } from '../src/rules/rule9';
import { rule10 } from '../src/rules/rule10';
import { rule11 } from '../src/rules/rule11';
import { rule12 } from '../src/rules/rule12';
import { rule13 } from '../src/rules/rule13';
import { rule14 } from '../src/rules/rule14';
import { rule15 } from '../src/rules/rule15';
import { rule16 } from '../src/rules/rule16';
import { rule17 } from '../src/rules/rule17';
import { rule18 } from '../src/rules/rule18';
import { rule19 } from '../src/rules/rule19';
import { rule40 } from '../src/rules/rule40';
import { cfgNumber, fileExists, globToRegExp, parseDate } from '../src/rules/util';
import { ctxOf, fakeProvider, referenceConfig, ruleConfig } from './helpers';

const run = (rule: { run: (c: never, k: never) => Promise<boolean | RuleOutcome> }, ctx: unknown, cfg: unknown) => rule.run(ctx as never, cfg as never);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('registry', () => {
  it('registers every built-in rule, one per config entry', () => {
    const ids = createBuiltInRegistry().list().map((r) => r.id);
    expect(ids.sort()).toEqual(Object.keys(referenceConfig.rules).sort());
  });
});

describe('rule1 branches / rule2 protected branches', () => {
  const branches = async () => [
    { name: 'main', protected: true }, { name: 'dev', protected: false }, { name: 'dependabot/x', protected: false }, { name: 'release/1', protected: true },
  ];
  it('rule1 ignores bot branches', async () => {
    const ctx = ctxOf(fakeProvider({ listBranches: branches }));
    expect(await run(rule1, ctx, ruleConfig('rule1', { min: 3 }))).toBe(true);
    expect(await run(rule1, ctx, ruleConfig('rule1', { min: 4 }))).toBe(false);
  });
  it('rule2 counts only matching protected branches', async () => {
    const ctx = ctxOf(fakeProvider({ listBranches: branches }));
    expect(await run(rule2, ctx, ruleConfig('rule2', { minProtectedBranches: 2 }))).toBe(true);
    expect(await run(rule2, ctx, ruleConfig('rule2', { minProtectedBranches: 2, branchPatterns: ['main'] }))).toBe(false);
  });
});

describe('rule3 share of open issues', () => {
  it('compares the share of open issues with the threshold and passes the since date', async () => {
    let since = '';
    let withPulls: boolean | undefined;
    const ctx = ctxOf(fakeProvider({ countIssuesSince: async (s, p) => ((since = s), (withPulls = p), { open: 3, total: 10 }) }));
    expect(await run(rule3, ctx, ruleConfig('rule3', { maxOpenPercentage: 30, days: 365 }))).toBe(true);
    expect(since.startsWith('2025-06-01')).toBe(true);
    expect(withPulls).toBe(false);
    expect(await run(rule3, ctx, ruleConfig('rule3', { maxOpenPercentage: 29 }))).toBe(false);
    await run(rule3, ctx, ruleConfig('rule3', { excludePullRequests: false }));
    expect(withPulls).toBe(true);
  });
  it('honors onNoIssues when no issue was active', async () => {
    const ctx = ctxOf(fakeProvider());
    expect(await run(rule3, ctx, ruleConfig('rule3'))).toBe(true);
    expect(await run(rule3, ctx, ruleConfig('rule3', { onNoIssues: 'fail' }))).toBe(false);
  });
  it('honors onIssuesDisabled', async () => {
    const ctx = ctxOf(fakeProvider({}, { issuesEnabled: false }));
    expect(await run(rule3, ctx, ruleConfig('rule3'))).toBe(true);
    expect(await run(rule3, ctx, ruleConfig('rule3', { onIssuesDisabled: 'fail' }))).toBe(false);
  });
  it('requires numeric config', async () => {
    await expect(run(rule3, ctxOf(fakeProvider()), ruleConfig('rule3', { maxOpenPercentage: 'x' }))).rejects.toBeInstanceOf(NotDeterminableError);
  });
});

describe('rule4 contributors', () => {
  const list = async () => [{ name: 'a', isBot: false, contributions: 1 }, { name: 'b', isBot: true, contributions: 1 }, { name: 'c', isBot: false, contributions: 1 }];
  it('excludes bots by default', async () => {
    const ctx = ctxOf(fakeProvider({ listContributors: list }));
    expect(await run(rule4, ctx, ruleConfig('rule4', { min: 2 }))).toBe(true);
    expect(await run(rule4, ctx, ruleConfig('rule4', { min: 3 }))).toBe(false);
    expect(await run(rule4, ctx, ruleConfig('rule4', { min: 3, excludeBots: false }))).toBe(true);
  });
});

describe('rule5 license', () => {
  it('GitHub compares exactly', async () => {
    const ctx = ctxOf(fakeProvider({}, { license: 'MIT' }));
    expect(await run(rule5, ctx, ruleConfig('rule5'))).toBe(true);
    expect(await run(rule5, ctx, ruleConfig('rule5', { licenses: ['mit'] }))).toEqual({ result: false, reason: { text: 'License not allowed: MIT', key: 'licenseNotAllowed', params: { license: 'MIT' } } });
  });
  it('allows MIT, Apache-2.0, ISC, MPL-2.0, EPL-2.0 and OSC-1.0 by default', async () => {
    for (const license of ['MIT', 'Apache-2.0', 'ISC', 'MPL-2.0', 'EPL-2.0', 'OSC-1.0']) expect(await run(rule5, ctxOf(fakeProvider({}, { license })), ruleConfig('rule5')), license).toBe(true);
    expect(await run(rule5, ctxOf(fakeProvider({}, { license: 'GPL-3.0' })), ruleConfig('rule5'))).toMatchObject({ result: false });
  });
  it('reads package.json only if no license was recognized', async () => {
    const asked: string[] = [];
    const stated = (content: string | null, license?: string, platform: 'github' | 'gitlab' = 'github') =>
      run(rule5, ctxOf(fakeProvider({ getFileText: async (path) => (asked.push(path), content) }, { license }, platform)), ruleConfig('rule5'));
    const pkg = (license: unknown) => JSON.stringify({ license });
    expect(await stated(pkg('MIT'), 'GPL-3.0')).toMatchObject({ result: false, reason: { params: { license: 'GPL-3.0' } } });
    expect(asked).toEqual([]);
    expect(await stated(pkg('Apache-2.0'))).toBe(true);
    expect(asked).toEqual(['package.json']);
    // GitHub does not know OSC-1.0, so it only passes this way.
    expect(await stated(pkg('OSC-1.0'))).toBe(true);
    expect(await stated(pkg('Apache-2.0'), 'other', 'gitlab')).toBe(true);
    expect(await stated(pkg('(GPL-3.0 OR MIT)'))).toBe(true);
    expect(await stated(pkg('GPL-3.0 or isc OR Zlib'))).toBe(true);
    const combined = ['GPL-3.0 AND (Apache-2.0 OR MIT OR ISC)', '(BSD-3-Clause OR MIT OR Zlib) AND AGPL-3.0', '(MIT) AND (GPL-3.0)', 'GPL-3.0 AND Zlib OR MIT', 'MIT WITH x', 'MIT OR', 'SEE LICENSE IN MIT'];
    for (const license of ['Beerware', '(MIT AND GPL-3.0)', ...combined]) expect(await stated(pkg(license)), license).toMatchObject({ result: false, reason: { key: 'licenseNotAllowed', params: { license } } });
    for (const content of [null, 'not json', 'null', '{}', pkg({ type: 'MIT' }), pkg(' '), pkg(`MIT${' '.repeat(200)}`)]) expect(await stated(content), String(content)).toMatchObject({ result: false, reason: { key: 'licenseUnknown' } });
  });
  it('GitLab compares case-insensitively', async () => {
    const ctx = ctxOf(fakeProvider({}, { license: 'mit' }, 'gitlab'));
    expect(await run(rule5, ctx, ruleConfig('rule5', { licenses: ['MIT'] }))).toBe(true);
  });
  it('fails without license and rejects empty allow list', async () => {
    expect(await run(rule5, ctxOf(fakeProvider({}, { license: undefined })), ruleConfig('rule5'))).toMatchObject({ result: false });
    await expect(run(rule5, ctxOf(fakeProvider()), ruleConfig('rule5', { licenses: [] }))).rejects.toBeInstanceOf(NotDeterminableError);
  });
});

describe('rule6 wiki', () => {
  const flagOnly = { requireContent: false, onDisabled: 'fail' };
  it('checks the feature flag and optional content', async () => {
    expect(await run(rule6, ctxOf(fakeProvider({}, { wikiEnabled: true })), ruleConfig('rule6', flagOnly))).toBe(true);
    expect(await run(rule6, ctxOf(fakeProvider({}, { wikiEnabled: false })), ruleConfig('rule6', flagOnly))).toBe(false);
    expect(await run(rule6, ctxOf(fakeProvider({ hasWikiPages: async () => false })), ruleConfig('rule6', { requireContent: true }))).toBe(false);
    expect(await run(rule6, ctxOf(fakeProvider({ hasWikiPages: async () => true })), ruleConfig('rule6', { requireContent: true }))).toBe(true);
    expect(await run(rule6, ctxOf(fakeProvider({}, { wikiEnabled: false })), ruleConfig('rule6', { available: false }))).toBe(true);
    expect(await run(rule6, ctxOf(fakeProvider({}, { wikiEnabled: true })), ruleConfig('rule6', { available: false, onDisabled: 'pass' }))).toBe(false);
  });
  it('passes a disabled wiki with onDisabled pass, but needs pages when the wiki is enabled (reference config)', async () => {
    let asked = false;
    const pages = (has: boolean) => async () => { asked = true; return has; };
    expect(await run(rule6, ctxOf(fakeProvider({ hasWikiPages: pages(true) }, { wikiEnabled: false })), ruleConfig('rule6'))).toBe(true);
    expect(asked).toBe(false);
    expect(await run(rule6, ctxOf(fakeProvider({ hasWikiPages: pages(false) }, { wikiEnabled: true })), ruleConfig('rule6'))).toBe(false);
    expect(await run(rule6, ctxOf(fakeProvider({ hasWikiPages: pages(true) }, { wikiEnabled: true })), ruleConfig('rule6'))).toBe(true);
  });
});

describe('rule7-9 numbers', () => {
  it('compare with min and reject non-numbers', async () => {
    const ctx = ctxOf(fakeProvider({}, { forks: 10, stars: 19, watchers: 20 }));
    expect(await run(rule7, ctx, ruleConfig('rule7'))).toBe(true);
    expect(await run(rule8, ctx, ruleConfig('rule8'))).toBe(false);
    expect(await run(rule9, ctx, ruleConfig('rule9'))).toBe(true);
    const bad = ctxOf(fakeProvider({}, { forks: undefined, stars: undefined, watchers: undefined }));
    for (const r of [rule7, rule8, rule9]) await expect(run(r, bad, ruleConfig(r.id))).rejects.toBeInstanceOf(NotDeterminableError);
    expect(rule9.platforms).toEqual(['github']);
  });
});

describe('rule10 archived/disabled', () => {
  it('matches configured values and optional visibility', async () => {
    expect(await run(rule10, ctxOf(fakeProvider()), ruleConfig('rule10'))).toBe(true);
    expect(await run(rule10, ctxOf(fakeProvider({}, { archived: true })), ruleConfig('rule10'))).toBe(false);
    expect(await run(rule10, ctxOf(fakeProvider({}, { disabled: true })), ruleConfig('rule10'))).toBe(false);
    expect(await run(rule10, ctxOf(fakeProvider({}, { isPublic: false })), ruleConfig('rule10', { requirePublic: true }))).toBe(false);
    expect(await run(rule10, ctxOf(fakeProvider({}, { archived: true })), ruleConfig('rule10', { archived: true }))).toBe(true);
  });
});

describe('rule11 readme', () => {
  it('measures trimmed length', async () => {
    const text = (n: number) => async () => `  ${'x'.repeat(n)}  \n\n`;
    /** Fixed values, so edits to `config.json` do not change what is tested. */
    const config = (overrides: Record<string, unknown> = {}) => ruleConfig('rule11', { minLength: 1000, ...overrides });
    expect(await run(rule11, ctxOf(fakeProvider({ getReadmeText: text(1000) })), config())).toBe(true);
    expect(await run(rule11, ctxOf(fakeProvider({ getReadmeText: text(999) })), config())).toBe(false);
    expect(await run(rule11, ctxOf(fakeProvider()), config())).toBe(false);
  });
});

describe('rule12 releases', () => {
  const releases = async () => [{ name: 'a', prerelease: true, hasNotes: false }, { name: 'b', prerelease: false, hasNotes: false }];
  it('skips pre-releases unless included', async () => {
    const ctx = ctxOf(fakeProvider({ listReleases: releases }));
    expect(await run(rule12, ctx, ruleConfig('rule12', { min: 2 }))).toBe(false);
    expect(await run(rule12, ctx, ruleConfig('rule12', { min: 2, includePrereleases: true }))).toBe(true);
  });
  it('is not determinable if older releases were not read and could decide', async () => {
    const ctx = ctxOf(fakeProvider({ listReleases: releases, releasesCapped: async () => true }));
    await expect(run(rule12, ctx, ruleConfig('rule12', { min: 2 }))).rejects.toBeInstanceOf(NotDeterminableError);
    expect(await run(rule12, ctx, ruleConfig('rule12', { min: 1 }))).toBe(true);
  });
});

describe('rule40 README has content', () => {
  const config = ruleConfig('rule40', { minLength: 10 });
  const readme = (text: string | null) => ctxOf(fakeProvider({ getReadmeText: async () => text }));
  it('passes from 10 characters of text, not counting surrounding whitespace', async () => {
    expect(await run(rule40, readme('x'.repeat(10)), config)).toBe(true);
    expect(await run(rule40, readme(`   ${'x'.repeat(9)}  \n\n`), config)).toBe(false);
  });
  it('fails without a README and uses 10 as default', async () => {
    expect(await run(rule40, readme(null), config)).toBe(false);
    expect(await run(rule40, readme('x'.repeat(10)), { ...config, config: {} })).toBe(true);
    expect(await run(rule40, readme('short'), { ...config, config: {} })).toBe(false);
  });
});

describe('rule13 community health', () => {
  const health = (pct: unknown, files: Record<string, boolean> = {}) => async () =>
    ({ healthPercentage: pct, files: { description: true, readme: true, license: true, contributing: true, code_of_conduct: true, issue_template: true, pull_request_template: true, ...files } }) as never;
  /** rule13 config with fixed values, so edits to `config.json` do not change what is tested. */
  const config = (overrides: Record<string, unknown> = {}) =>
    ruleConfig('rule13', { min_health_percentage: 80, code_of_conduct: false, contributing: false, issue_template: false, pull_request_template: false, license: false, readme: false, ...overrides });
  it('checks percentage and required flags', async () => {
    expect(await run(rule13, ctxOf(fakeProvider({ getCommunityHealth: health(80) })), config())).toBe(true);
    expect(await run(rule13, ctxOf(fakeProvider({ getCommunityHealth: health(79) })), config())).toBe(false);
    expect(await run(rule13, ctxOf(fakeProvider({ getCommunityHealth: health(90, { contributing: false }) })), config({ contributing: true }))).toBe(false);
    expect(await run(rule13, ctxOf(fakeProvider({ getCommunityHealth: health(90, { contributing: false }) })), config())).toBe(true);
  });
  it('rejects invalid percentages', async () => {
    for (const v of [undefined, -1, 101, '90']) {
      await expect(run(rule13, ctxOf(fakeProvider({ getCommunityHealth: health(v) })), config())).rejects.toBeInstanceOf(NotDeterminableError);
    }
  });
});

describe('rule14 branch protection', () => {
  const prot = (p: object) => fakeProvider({ getDefaultBranchProtection: async () => p as never });
  it('requires protection, accepts rulesets', async () => {
    expect(await run(rule14, ctxOf(prot({ protected: true })), ruleConfig('rule14'))).toBe(true);
    expect(await run(rule14, ctxOf(prot({ protected: false })), ruleConfig('rule14'))).toBe(false);
    expect(await run(rule14, ctxOf(prot({ protected: false, rulesetProtected: true })), ruleConfig('rule14'))).toBe(true);
    expect(await run(rule14, ctxOf(prot({ protected: false, rulesetProtected: true })), ruleConfig('rule14', { acceptRulesets: false }))).toBe(false);
  });
  it('checks hardening options on GitHub', async () => {
    const full = { protected: true, requiredApprovals: 1, allowForcePushes: false, allowDeletions: false };
    const cfg = { minRequiredApprovals: 2 };
    expect(await run(rule14, ctxOf(prot(full)), ruleConfig('rule14', cfg))).toBe(false);
    expect(await run(rule14, ctxOf(prot({ ...full, requiredApprovals: 2 })), ruleConfig('rule14', cfg))).toBe(true);
    expect(await run(rule14, ctxOf(prot({ ...full, allowForcePushes: true })), ruleConfig('rule14', { disallowForcePushes: true }))).toBe(false);
    expect(await run(rule14, ctxOf(prot({ ...full, allowDeletions: true })), ruleConfig('rule14', { disallowDeletions: true }))).toBe(false);
    expect(await run(rule14, ctxOf(prot(full)), ruleConfig('rule14', { disallowForcePushes: true, disallowDeletions: true }))).toBe(true);
  });
  it('reports hardening as not determinable without rights', async () => {
    const noRights = { protected: true };
    for (const cfg of [{ minRequiredApprovals: 1 }, { disallowForcePushes: true }, { disallowDeletions: true }]) {
      await expect(run(rule14, ctxOf(prot(noRights)), ruleConfig('rule14', cfg))).rejects.toBeInstanceOf(NotDeterminableError);
    }
  });
  it('ignores approvals and deletion options on GitLab', async () => {
    const gl = fakeProvider({ getDefaultBranchProtection: async () => ({ protected: true }) }, {}, 'gitlab');
    expect(await run(rule14, ctxOf(gl), ruleConfig('rule14', { minRequiredApprovals: 3, disallowDeletions: true }))).toBe(true);
  });
});

describe('rule15 age / rule16 last update', () => {
  it('rule15 compares created_at with min_days_old', async () => {
    expect(await run(rule15, ctxOf(fakeProvider({}, { createdAt: '2025-12-01T00:00:00Z' })), ruleConfig('rule15'))).toBe(true);
    expect(await run(rule15, ctxOf(fakeProvider({}, { createdAt: '2026-03-01T00:00:00Z' })), ruleConfig('rule15'))).toBe(false);
    await expect(run(rule15, ctxOf(fakeProvider({}, { createdAt: 'garbage' })), ruleConfig('rule15'))).rejects.toBeInstanceOf(NotDeterminableError);
  });
  it('rule16 uses the configured date field; future dates are current', async () => {
    const p = fakeProvider({ getLastCodeActivity: async () => '2026-01-01T00:00:00Z' }, { lastProjectActivity: '2026-05-30T00:00:00Z' });
    expect(await run(rule16, ctxOf(p), ruleConfig('rule16', { last_updated_days: 90 }))).toBe(false);
    expect(await run(rule16, ctxOf(p), ruleConfig('rule16', { last_updated_days: 90, dateField: 'lastProjectActivity' }))).toBe(true);
    // Reference config: code activity within 365 days.
    expect(await run(rule16, ctxOf(p), ruleConfig('rule16'))).toBe(true);
    expect(await run(rule16, ctxOf(fakeProvider({ getLastCodeActivity: async () => '2025-05-01T00:00:00Z' })), ruleConfig('rule16'))).toBe(false);
    expect(await run(rule16, ctxOf(fakeProvider({ getLastCodeActivity: async () => '2027-01-01T00:00:00Z' })), ruleConfig('rule16'))).toBe(true);
    await expect(run(rule16, ctxOf(fakeProvider()), ruleConfig('rule16'))).rejects.toBeInstanceOf(NotDeterminableError);
  });
});

describe('rule17 npm downloads', () => {
  const npmFetch = (downloads: unknown, repoUrl = 'git+https://github.com/o/r.git', dlStatus = 200): typeof fetch =>
    (async (url: string) =>
      String(url).includes('api.npmjs.org') ? json({ downloads }, dlStatus) : json({ repository: { url: repoUrl } })) as unknown as typeof fetch;
  const ctx = (f: typeof fetch, ...pkg: [string?]) => ctxOf(fakeProvider(), { fetch: f }, { npmPackage: pkg.length ? pkg[0] : '@s/p' });
  /** Fixed values, so edits to `config.json` do not change what is tested. */
  const config = (overrides: Record<string, unknown> = {}) =>
    ruleConfig('rule17', { 'last-year': true, 'last-month': false, 'last-week': false, verifyRepositoryLink: true, onMissingPackage: 'fail', downloads: 1000, ...overrides });
  it('passes with enough downloads and matching repository', async () => {
    expect(await run(rule17, ctx(npmFetch(1000)), config())).toBe(true);
    expect(await run(rule17, ctx(npmFetch(999)), config())).toBe(false);
  });
  it('fails when the package belongs to another repo unless verification is off', async () => {
    const f = npmFetch(5000, 'https://github.com/other/thing');
    expect(await run(rule17, ctx(f), config())).toBe(false);
    expect(await run(rule17, ctx(f), config({ verifyRepositoryLink: false }))).toBe(true);
  });
  it('maps 404 to false, others and bad types to not determinable', async () => {
    const notFound = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    expect(await run(rule17, ctx(notFound), config())).toBe(false);
    const down = (async () => new Response('', { status: 503 })) as unknown as typeof fetch;
    await expect(run(rule17, ctx(down), config())).rejects.toBeInstanceOf(NotDeterminableError);
    await expect(run(rule17, ctx(npmFetch('many')), config())).rejects.toBeInstanceOf(NotDeterminableError);
    await expect(run(rule17, ctx(npmFetch(1)), config({ 'last-year': false }))).rejects.toBeInstanceOf(NotDeterminableError);
  });
  it('handles a missing package name via onMissingPackage', async () => {
    const c = ctx(npmFetch(1), undefined);
    expect(await run(rule17, c, config())).toBe(false);
    expect(await rule17.precondition?.(c as never, config())).toBe(true);
    expect(await rule17.precondition?.(c as never, config({ onMissingPackage: 'skip' }))).toBe(false);
  });
});

describe('rule18 owner-wide default', () => {
  it('accepts the SECURITY.md of the owner on GitHub unless includeOrgDefaults is off', async () => {
    const asked: string[] = [];
    const p = fakeProvider({ hasOwnerDefaultFile: async (f) => { asked.push(f); return true; } });
    expect(await run(rule18, ctxOf(p), ruleConfig('rule18'))).toBe(true);
    expect(asked).toEqual(['SECURITY.md']);
    expect(await run(rule18, ctxOf(p), ruleConfig('rule18', { includeOrgDefaults: false }))).toBe(false);
    expect(await run(rule18, ctxOf(fakeProvider()), ruleConfig('rule18'))).toBe(false);
    const gitlab = { ...p, platform: 'gitlab' as const };
    expect(await run(rule18, ctxOf(gitlab), ruleConfig('rule18'))).toBe(false);
  });
});

describe('rule18 file check', () => {
  const files = (present: Record<string, number>) =>
    fakeProvider({ getFile: async (p) => (p in present ? { name: p.split('/').pop()!, path: p, type: 'file', size: present[p]! } : null) });
  it('finds the file in search paths', async () => {
    expect(await run(rule18, ctxOf(files({ '.github/SECURITY.md': 5 })), ruleConfig('rule18'))).toBe(true);
    expect(await run(rule18, ctxOf(files({ 'SECURITY.md': 5 })), ruleConfig('rule18'))).toBe(true);
    expect(await run(rule18, ctxOf(files({})), ruleConfig('rule18'))).toBe(false);
  });
  it('requires non-empty files unless disabled', async () => {
    expect(await run(rule18, ctxOf(files({ 'SECURITY.md': 0 })), ruleConfig('rule18'))).toBe(false);
    expect(await run(rule18, ctxOf(files({ 'SECURITY.md': 0 })), ruleConfig('rule18', { requireNonEmpty: false }))).toBe(true);
  });
  it('compares the exact (case-sensitive) name and needs a filename', async () => {
    const wrongCase = fakeProvider({ getFile: async (p) => ({ name: 'security.md', path: p, type: 'file', size: 1 }) });
    expect(await run(rule18, ctxOf(wrongCase), ruleConfig('rule18'))).toBe(false);
    await expect(fileExists(ctxOf(fakeProvider()), ruleConfig('rule18', { filename: '' }))).rejects.toBeInstanceOf(NotDeterminableError);
  });
});

describe('rule19 website', () => {
  const okFetch = (async () => new Response(null, { status: 200 })) as unknown as typeof fetch;
  const pub = async () => ['93.184.216.34'];
  const svc = { fetch: okFetch, resolveHost: pub };
  it('requireWebsite decides when no URL exists', async () => {
    expect(await run(rule19, ctxOf(fakeProvider(), svc), ruleConfig('rule19'))).toBe(false);
    expect(await run(rule19, ctxOf(fakeProvider(), svc), ruleConfig('rule19', { requireWebsite: false }))).toBe(true);
  });
  it('checks homepage and pages URLs', async () => {
    const p = fakeProvider({ getPagesUrl: async () => ({ url: 'https://p.example', ready: true }) }, { homepage: 'h.example' });
    expect(await run(rule19, ctxOf(p, svc), ruleConfig('rule19'))).toBe(true);
    const bad = (async () => new Response(null, { status: 500 })) as unknown as typeof fetch;
    expect(await run(rule19, ctxOf(p, { ...svc, fetch: bad }), ruleConfig('rule19'))).toBe(false);
    const errored = fakeProvider({ getPagesUrl: async () => ({ url: 'https://p.example', ready: false }) });
    expect(await run(rule19, ctxOf(errored, svc), ruleConfig('rule19'))).toBe(false);
  });
  it('checks a URL that is both homepage and Pages site only once', async () => {
    let calls = 0;
    const counting = (async () => (calls++, new Response(null, { status: 200 }))) as unknown as typeof fetch;
    const p = fakeProvider({ getPagesUrl: async () => ({ url: 'https://p.example/x/', ready: true }) }, { homepage: 'https://p.example/x/' });
    expect(await run(rule19, ctxOf(p, { fetch: counting, resolveHost: pub }), ruleConfig('rule19'))).toBe(true);
    expect(calls).toBe(1);
  });
  it('blocks private targets (SSRF)', async () => {
    const p = fakeProvider({}, { homepage: 'http://intranet.example' });
    expect(await run(rule19, ctxOf(p, { ...svc, resolveHost: async () => ['10.0.0.5'] }), ruleConfig('rule19', { requireWebsite: false }))).toBe(false);
  });
});

describe('util', () => {
  it('globs, numbers and dates', () => {
    expect(globToRegExp('release/*').test('release/1.x')).toBe(true);
    expect(globToRegExp('a.b').test('axb')).toBe(false);
    expect(() => cfgNumber(ruleConfig('rule1', { min: undefined }), 'nope')).toThrow(NotDeterminableError);
    expect(parseDate('2026-01-01', 'f').getUTCFullYear()).toBe(2026);
  });
});
