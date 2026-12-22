// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProjectSummary, RunDetail, RunSummary, VariantInfo } from '../src/core/results';
import type { ProjectType } from '../src/core/projectTypes';
import type { Prio } from '../src/core/types';
import { invalidateData, loadAllProjects, loadIndex, loadJson, loadProject, loadRules, loadRun, loadVariantsData } from '../src/ui/data';
import { formatDate } from '../src/ui/format';
import { appliedSelection, donutArc, toggled, SCORE_SELECTIONS, selectScores, searchRules, prioCounts, rulesOfType, importTags, kindSelection, selectKind, flattenRuns, knownVariantIds, lastRunOfVariant, nextRunApiCost, runKpis, rowTarget, filterProjects, rulesForType, changeOf, clone, DEFAULT_PROJECT_SORT, nextProjectSort, sortProjects, closeTabIn, openTabIn, compareRuleIds, effectiveVariantId, failedByType, failureCounts, groupProjectsByVariant, hydrateResults, scoreDelta, stableStringify } from '../src/ui/logic';

/** A run file with the given results. */
const run = (results: [string, boolean][]): Pick<RunDetail, 'results'> => ({ results: results.map(([id, result]) => ({ id, prio: 1 as const, result })) });
/** A run summary whose failed rules are the failing results. */
const summary = (results: [string, boolean][], over: Partial<RunSummary> = {}): RunSummary => ({
  id: '20260101T000000Z-default', at: 'x', status: 'green', counts: { passed: 0, failed: 0, errors: 0 },
  failed: results.filter(([, ok]) => !ok).map(([id]) => ({ id, prio: 1 as const })), ...over,
});

describe('changeOf', () => {
  const r = (result: boolean) => ({ id: 'rule1', title: '', description: '', prio: 1 as const, result });
  it('classifies changes against the previous run', () => {
    expect(changeOf(r(true), undefined)).toBe('first');
    expect(changeOf(r(true), run([['other', true]]))).toBe('first');
    expect(changeOf(r(true), run([['rule1', true]]))).toBe('unchanged');
    expect(changeOf(r(true), run([['rule1', false]]))).toBe('nowPassing');
    expect(changeOf(r(false), run([['rule1', true]]))).toBe('nowFailing');
  });
});

describe('failureCounts / compareRuleIds', () => {
  it('counts failing projects per rule', () => {
    const counts = failureCounts([summary([['a', false], ['b', true]]), summary([['a', false], ['b', false]])]);
    expect([...counts]).toEqual([['a', 2], ['b', 1]]);
  });
  it('leaves out rules that are not scored on request', () => {
    const runs = [{ failed: [{ id: 'a', prio: 1 as const }, { id: 'b', prio: 0 as const }] }];
    expect([...failureCounts(runs)]).toEqual([['a', 1], ['b', 1]]);
    expect([...failureCounts(runs, true)]).toEqual([['a', 1]]);
  });
  it('orders rule ids numerically', () => {
    expect(['rule10', 'rule2', 'my-rule', 'rule1'].sort(compareRuleIds)).toEqual(['my-rule', 'rule1', 'rule2', 'rule10']);
    expect(compareRuleIds('a', 'b')).toBeLessThan(0);
  });
});

describe('selectScores', () => {
  const project = (name: string, passed: number, at: string) => ({ name, at, counts: { passed, failed: 10 - passed, errors: 0, score: passed * 10 } });
  // Average score: 50 %
  const projects = [project('a', 1, '2026-01-03'), project('b', 9, '2026-01-01'), project('c', 5, '2026-01-04'), project('d', 6, '2026-01-02'), project('e', 4, '2026-01-05')];
  const names = (...args: Parameters<typeof selectScores>) => selectScores(...args).map((s) => (s.project as { name: string }).name);
  it('picks the latest, top, worst and average projects', () => {
    expect(names(projects, 'latest', 3)).toEqual(['e', 'c', 'a']);
    expect(names(projects, 'top', 2)).toEqual(['b', 'd']);
    expect(names(projects, 'worst', 2)).toEqual(['a', 'e']);
    expect(names(projects, 'average', 3)).toEqual(['d', 'c', 'e']);
    expect(selectScores(projects, 'top', 1)[0]!.rate).toBe(90);
  });
  it('starts with the latest, shows 10 and leaves out projects without a result', () => {
    expect(SCORE_SELECTIONS[0]).toBe('latest');
    const many = Array.from({ length: 12 }, (_, i) => project(`p${i}`, 5, '2026-01-01'));
    expect(selectScores(many, 'latest')).toHaveLength(10);
    const untested = { name: 'x', at: '', counts: { passed: 0, failed: 0, errors: 0 } };
    for (const s of SCORE_SELECTIONS) expect(selectScores([untested], s), s).toEqual([]);
  });
  it('does not change the order of the given list', () => {
    const before = projects.map((p) => p.name);
    selectScores(projects, 'top');
    expect(projects.map((p) => p.name)).toEqual(before);
  });
});

describe('status filter of the donut', () => {
  const list = (['red', 'yellow', 'green'] as const).map((status) => ({ name: status, owner: 'o', repo: status, status }));
  const names = (statuses: ('red' | 'yellow' | 'green')[], query = '') => filterProjects(list, { query, statuses, type: '' }).map((p) => p.name);
  it('adds and removes a status and shows the projects of all selected ones', () => {
    expect(toggled(['red'], 'yellow')).toEqual(['red', 'yellow']);
    expect(toggled(['red', 'yellow'], 'red')).toEqual(['yellow']);
    expect(names(['red'])).toEqual(['red']);
    expect(names(['red', 'yellow'])).toEqual(['red', 'yellow']);
    expect(names(['red', 'yellow'], 'yel')).toEqual(['yellow']);
    expect(names([])).toEqual(['red', 'yellow', 'green']);
  });
  it('stores a selection of all projects as no filter and drops unknown ids', () => {
    expect(appliedSelection(['b', 'gone'], ['a', 'b'])).toEqual(['b']);
    expect(appliedSelection(['b', 'a'], ['a', 'b'])).toEqual([]);
    expect(appliedSelection([], ['a', 'b'])).toEqual([]);
  });
  it('draws segments clockwise from the top, also a full circle', () => {
    expect(donutArc(0, 0.5, 40)).toBe('M50.000 10.000 A40 40 0 0 1 90.000 50.000 A40 40 0 0 1 50.000 90.000');
    expect(donutArc(0, 1, 40)).toBe('M50.000 10.000 A40 40 0 0 1 50.000 90.000 A40 40 0 0 1 50.000 10.000');
  });
});

describe('formatDate', () => {
  it('formats per locale and passes invalid dates through', () => {
    expect(formatDate('2026-10-14T10:32:00Z', 'en')).toBe('Oct 14, 2026');
    expect(formatDate('2026-10-14T10:32:00Z', 'de')).toContain('2026');
    expect(formatDate('2026-10-14T10:32:00Z', 'en', true)).toContain('2026');
    expect(formatDate('nonsense', 'en')).toBe('nonsense');
  });
});

describe('loadJson', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('caches successful loads and retries after a failure', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValue({ ok: true, json: async () => ({ v: 1 }) });
    vi.stubGlobal('fetch', fetchMock);
    await expect(loadJson('retry.json')).rejects.toThrow(/500/);
    await new Promise((r) => setTimeout(r, 0));
    expect(await loadJson('retry.json')).toEqual({ v: 1 });
    expect(await loadJson('retry.json')).toEqual({ v: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('falls back to the built-in variant when variants.json is missing', async () => {
    invalidateData();
    const rules = { generatedAt: 'g', rules: { rule1: { title: 't', description: '', prio: 1, enabled: true, config: { min: 2 } }, rule2: { title: 't', description: '', prio: 3, enabled: false, config: {} } } };
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (String(u).includes('variants.json') ? { ok: false, status: 404 } : { ok: true, json: async () => rules })));
    const data = await loadVariantsData();
    expect(data.variants).toHaveLength(1);
    expect(data.variants[0]).toMatchObject({ id: 'default', builtin: true, counts: { mandatory: 1, optional: 0, informative: 0 }, rules: { rule1: { enabled: true, config: { min: 2 } } } });
  });
  it('loads all projects of an index', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => ({ ok: true, json: async () => ({ id: String(u) }) })));
    const out = await loadAllProjects({ generatedAt: '', projects: [{ id: 'a' }, { id: 'b' }] } as never);
    expect(out).toHaveLength(2);
  });
});

describe('failedByType / scoreDelta', () => {
  it('counts failures per type and ignores conditional rules', () => {
    const failed = [{ id: 'a', prio: 1 as const }, { id: 'c', prio: 2 as const }, { id: 'd', prio: 3 as const }, { id: 'e', prio: 3 as const }, { id: 'f', prio: 0 as const }];
    expect(failedByType({ failed })).toEqual({ mandatory: 1, optional: 1, informative: 2 });
  });
  it('computes the delta only when both scores exist', () => {
    expect(scoreDelta(90, 85)).toBe(5);
    expect(scoreDelta(80, 85)).toBe(-5);
    expect(scoreDelta(undefined, 85)).toBeUndefined();
    expect(scoreDelta(80, undefined)).toBeUndefined();
  });
});


describe('clone', () => {
  it('deep copies reactive proxies that structuredClone rejects', async () => {
    const { reactive } = await import('vue');
    const state = reactive({ a: { b: [1, 2] } });
    expect(() => structuredClone(state)).toThrow();
    const copy = clone(state);
    copy.a.b.push(3);
    expect(state.a.b).toEqual([1, 2]);
    expect(copy.a.b).toEqual([1, 2, 3]);
  });
});

describe('results helpers', async () => {
  const { flattenRuns, periodRange, filterRuns, timeTicks, failuresInRuns } = await import('../src/ui/logic');
  const entry = (at: string, variantId: string | undefined, fails: string[]): RunSummary => ({
    id: `${at}-${variantId ?? 'default'}`, at, status: fails.length ? 'red' : 'green', counts: { passed: 1, failed: fails.length, errors: 0 }, variantId,
    failed: fails.map((id) => ({ id, prio: id === 'a' ? (1 as const) : (2 as const) })),
  });
  const project = (id: string, runs: RunSummary[]) => ({ id, name: id, platform: 'github' as const, host: 'h', owner: 'o', repo: id, url: '', runs });
  const projects = [
    project('p1', [entry('2026-10-20T00:00:00Z', undefined, ['a']), entry('2026-08-01T00:00:00Z', 'strict', [])]),
    project('p2', [entry('2026-10-25T00:00:00Z', 'adhoc', ['a', 'b'])]),
  ];
  const now = new Date('2026-11-04T00:00:00Z');

  it('flattens runs newest first', () => {
    const runs = flattenRuns(projects);
    expect(runs.map((r) => `${r.project.id}:${r.run.variantId ?? 'default'}`)).toEqual(['p2:adhoc', 'p1:default', 'p1:strict']);
    expect(flattenRuns([project('x', [entry('garbage', undefined, [])])])).toEqual([]);
  });
  it('computes period ranges including custom dates', () => {
    expect(periodRange('30d', now).from).toBe(now.getTime() - 30 * 86_400_000);
    expect(periodRange('12m', now).from).toBe(now.getTime() - 365 * 86_400_000);
    expect(periodRange('all', now).from).toBe(Number.NEGATIVE_INFINITY);
    const c = periodRange('custom', now, { from: '2026-10-01', to: '2026-10-31' });
    expect(new Date(c.from).toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(new Date(c.to).toISOString()).toBe('2026-10-31T23:59:59.999Z');
    expect(periodRange('custom', now, { from: 'bad', to: 'bad' })).toEqual({ from: Number.NEGATIVE_INFINITY, to: now.getTime() });
  });
  it('filters by period, variant and project', () => {
    const runs = flattenRuns(projects);
    const base = { ...periodRange('90d', now), variant: 'all', projects: [] as string[] };
    expect(filterRuns(runs, base)).toHaveLength(2); // the August run is older than 90 days
    expect(filterRuns(runs, { ...base, from: Number.NEGATIVE_INFINITY })).toHaveLength(3);
    expect(filterRuns(runs, { ...base, variant: 'default' }).map((r) => r.project.id)).toEqual(['p1']);
    expect(filterRuns(runs, { ...base, variant: 'adhoc' }).map((r) => r.project.id)).toEqual(['p2']);
    expect(filterRuns(runs, { ...base, projects: ['p2'] })).toHaveLength(1);
  });
  it('picks tick steps by span', () => {
    const day = 86_400_000;
    const start = Date.UTC(2026, 9, 1);
    const weekly = timeTicks(start, start + 30 * day);
    expect(weekly.format).toBe('day');
    expect(weekly.ticks[1]! - weekly.ticks[0]!).toBe(7 * day);
    expect(timeTicks(start, start + 90 * day).ticks[1]! - timeTicks(start, start + 90 * day).ticks[0]!).toBe(14 * day);
    const monthly = timeTicks(Date.UTC(2026, 0, 15), Date.UTC(2026, 6, 15));
    expect(monthly.format).toBe('month');
    expect(monthly.ticks.map((t) => new Date(t).getUTCMonth())).toEqual([1, 2, 3, 4, 5, 6]);
    const quarterly = timeTicks(Date.UTC(2025, 0, 1), Date.UTC(2026, 11, 31));
    expect(quarterly.ticks.map((t) => new Date(t).getUTCMonth())).toEqual([0, 3, 6, 9, 0, 3, 6, 9]);
  });
  it('counts failures per check across runs', () => {
    expect(failuresInRuns(flattenRuns(projects))).toEqual([['a', 2], ['b', 1]]);
  });
});

describe('stableStringify', () => {
  it('ignores key order but not values or array order', () => {
    expect(stableStringify({ a: 1, b: { y: 2, x: [1, 2] } })).toBe(stableStringify({ b: { x: [1, 2], y: 2 }, a: 1 }));
    expect(stableStringify({ a: [1, 2] })).not.toBe(stableStringify({ a: [2, 1] }));
    expect(stableStringify({ a: 1 })).not.toBe(stableStringify({ a: '1' }));
    expect(stableStringify(undefined)).toBe('null');
  });
});

describe('hydrateResults and run loading', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('adds titles from the rules and falls back to the id', () => {
    const detail: RunDetail = { id: 'r', results: [{ id: 'rule1', prio: 1, result: true }, { id: 'gone', prio: 2, result: false, error: 'HTTP 403' }, { id: 'why', prio: 3, result: false, reason: { text: 'r' } }] };
    expect(hydrateResults(detail, { rule1: { title: 'T', description: 'D' } })).toEqual([
      { id: 'rule1', prio: 1, result: true, title: 'T', description: 'D' },
      { id: 'gone', prio: 2, result: false, title: 'gone', description: '', error: 'HTTP 403' },
      { id: 'why', prio: 3, result: false, title: 'why', description: '', reason: { text: 'r' } },
    ]);
    expect(hydrateResults(detail)[0]!.title).toBe('rule1');
  });
  it('loads the new layout, and converts a legacy project file on the fly', async () => {
    invalidateData();
    const legacy = {
      id: 'p', name: 'P', platform: 'github', host: 'h', owner: 'o', repo: 'p', url: 'u',
      history: [{ at: '2026-01-02T00:00:00Z', status: 'red', counts: { passed: 0, failed: 1, errors: 0 }, variantId: 'default', results: [{ id: 'rule1', title: 'T', description: 'D', prio: 1, result: false }] }],
    };
    const files: Record<string, unknown> = { 'projects/p.json': legacy };
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      const key = String(u).replace('./data/', '');
      return key in files ? { ok: true, json: async () => files[key] } : { ok: false, status: 404 };
    }));
    const summaryLegacy = await loadProject('p');
    expect(summaryLegacy.runs.map((r) => r.id)).toEqual(['20260102T000000Z-default']);
    expect(summaryLegacy.runs[0]!.failed).toEqual([{ id: 'rule1', prio: 1 }]);
    expect((await loadRun('p', '20260102T000000Z-default')).results).toEqual([{ id: 'rule1', prio: 1, result: false }]);
    files['projects/q/index.json'] = { id: 'q', runs: [] };
    files['projects/q/runs/20260102T000000Z-default.json'] = { id: '20260102T000000Z-default', results: [] };
    expect((await loadProject('q')).runs).toEqual([]);
    expect((await loadRun('q', '20260102T000000Z-default')).id).toBe('20260102T000000Z-default');
    await expect(loadRun('q', '../etc/passwd')).rejects.toThrow(/Invalid run id/);
  });
});

describe('effectiveVariantId', () => {
  it('reuses a known, non-ad-hoc variant; falls back to default otherwise', () => {
    expect(effectiveVariantId(undefined, new Set(['strict']))).toBe('default');
    expect(effectiveVariantId('adhoc', new Set(['strict']))).toBe('default');
    expect(effectiveVariantId('strict', new Set(['strict']))).toBe('strict');
    expect(effectiveVariantId('deleted', new Set(['strict']))).toBe('default');
    expect(effectiveVariantId('strict', undefined)).toBe('strict');
  });
});

describe('groupProjectsByVariant', () => {
  it('groups never-tested and ad hoc projects under the default variant, otherwise reuses the last variant', () => {
    const projects = [
      { id: 'never-tested' },
      { id: 'last-default', variantId: 'default' },
      { id: 'last-strict', variantId: 'strict' },
      { id: 'another-strict', variantId: 'strict' },
      { id: 'last-adhoc', variantId: 'adhoc' },
    ];
    const groups = groupProjectsByVariant(projects, new Set(['default', 'strict']));
    expect([...groups]).toEqual([
      ['default', ['never-tested', 'last-default', 'last-adhoc']],
      ['strict', ['last-strict', 'another-strict']],
    ]);
  });
  it('falls back to default when the stored variant no longer exists', () => {
    const groups = groupProjectsByVariant([{ id: 'p', variantId: 'deleted' }], new Set(['default']));
    expect([...groups]).toEqual([['default', ['p']]]);
  });
  it('trusts the stored variant id when the known set could not be determined', () => {
    const groups = groupProjectsByVariant([{ id: 'p', variantId: 'strict' }], undefined);
    expect([...groups]).toEqual([['strict', ['p']]]);
  });
  it('returns an empty map for no projects', () => {
    expect(groupProjectsByVariant([], new Set())).toEqual(new Map());
  });
});

describe('checks per project type', () => {
  const rules: Record<string, { prio: Prio; enabled: boolean; projectTypes?: ProjectType[] }> = {
    all: { prio: 1, enabled: true },
    lib: { prio: 2, enabled: true, projectTypes: ['component', 'tooling'] },
    guide: { prio: 3, enabled: true, projectTypes: ['guidance'] },
    off: { prio: 3, enabled: false, projectTypes: ['guidance'] },
    admin: { prio: 0, enabled: true },
  };

  it('keeps all checks without a type and checks without project types in every type', () => {
    expect(Object.keys(rulesOfType(rules))).toEqual(['all', 'lib', 'guide', 'off', 'admin']);
    expect(Object.keys(rulesOfType(rules, ''))).toHaveLength(5);
    expect(Object.keys(rulesOfType(rules, 'component'))).toEqual(['all', 'lib', 'admin']);
    expect(Object.keys(rulesOfType(rules, 'guidance'))).toEqual(['all', 'guide', 'off', 'admin']);
  });

  it('counts enabled checks per priority, not scored ones separately', () => {
    expect(prioCounts(rules)).toEqual({ 0: 1, 1: 1, 2: 1, 3: 1 });
    expect(prioCounts(rulesOfType(rules, 'guidance'))).toEqual({ 0: 1, 1: 1, 2: 0, 3: 1 });
    expect(prioCounts({})).toEqual({ 0: 0, 1: 0, 2: 0, 3: 0 });
  });
});

describe('searchRules', () => {
  const list = [
    { id: 'rule5', texts: ['Lizenz', 'Das Projekt steht unter einer erlaubten Lizenz.', 'allowed: MIT'] },
    { id: 'rule15', texts: ['Letzter Commit', 'Der letzte Commit ist jung genug.', 'days: 180'] },
    { id: 'rule50', texts: ['Licença', 'Geschützte Branches', ''] },
    { id: 'acme-5', texts: ['Plug-in', 'Eigene Regel', ''] },
  ];
  const ids = (query: string): string[] => searchRules(list, query).map((r) => r.id);

  it('finds exactly the rule with a number, in all spellings', () => {
    for (const q of ['5', '05', '#5', 'rule5', 'Rule 5', 'Regel 5', 'regra 5']) expect(ids(q), q).toEqual(['rule5']);
    expect(ids('5 commit')).toEqual([]);
  });
  it('searches a number that no rule has as text', () => {
    expect(ids('180')).toEqual(['rule15']);
    expect(ids('99')).toEqual([]);
  });
  it('finds names, descriptions and thresholds; every word must occur, ignoring case and accents', () => {
    expect(ids('LIZENZ')).toEqual(['rule5']);
    expect(ids('licenca')).toEqual(['rule50']);
    expect(ids('geschutzt')).toEqual(['rule50']);
    expect(ids('jung commit')).toEqual(['rule15']);
    expect(ids('allowed')).toEqual(['rule5']);
    expect(ids('acme')).toEqual(['acme-5']);
    expect(ids('lizenz commit')).toEqual([]);
  });
  it('returns all rules for an empty search', () => {
    expect(ids('  ')).toHaveLength(4);
  });
});

describe('project and tag tabs', () => {
  const project = (id: string) => ({ kind: 'project', id }) as const;
  const tag = (id: string) => ({ kind: 'tag', id }) as const;

  it('appends every new tab at the end and ignores already open ones', () => {
    const open = openTabIn([tag('tonecheck')], project('vite'));
    expect(open).toEqual([tag('tonecheck'), project('vite')]);
    expect(openTabIn(open, tag('tonecheck'))).toBe(open);
    expect(openTabIn(open, tag('vite'))).toEqual([...open, tag('vite')]);
  });

  it('closes a tab and keeps the order of the others', () => {
    expect(closeTabIn([project('a'), tag('a'), project('c')], tag('a'))).toEqual([project('a'), project('c')]);
    expect(closeTabIn([project('a')], project('x'))).toEqual([project('a')]);
  });
});

describe('project table sorting', () => {
  const p = (name: string, status: 'green' | 'red' | 'yellow' | 'blue' | 'none', passed: number, failed: number, at = ''): Parameters<typeof sortProjects>[0][number] => ({ name, status, counts: { passed, failed, errors: 0, ...(passed + failed ? { score: passed * 10 } : {}) }, at });
  const data = [
    p('b', 'blue', 5, 5, '2026-01-02T00:00:00Z'),
    p('a', 'red', 2, 8, '2026-01-03T00:00:00Z'),
    p('c', 'green', 10, 0, '2026-01-01T00:00:00Z'),
    p('d', 'none', 0, 0),
    p('e', 'yellow', 8, 2, '2026-01-03T00:00:00Z'),
  ];
  const names = (sort: Parameters<typeof sortProjects>[1]): string[] => sortProjects(data, sort).map((x) => x.name);

  it('defaults to newest run first, ties alphabetical, never tested last', () => {
    expect(names(DEFAULT_PROJECT_SORT)).toEqual(['a', 'e', 'b', 'c', 'd']);
  });

  it('sorts names ascending and descending', () => {
    expect(names({ key: 'name', dir: 'asc' })).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(names({ key: 'name', dir: 'desc' })).toEqual(['e', 'd', 'c', 'b', 'a']);
  });

  it('sorts status green, blue, yellow, red, not evaluated', () => {
    expect(names({ key: 'status', dir: 'asc' })).toEqual(['c', 'b', 'e', 'a', 'd']);
  });

  it('sorts score high to low with untested last, and results by passed count', () => {
    expect(names({ key: 'score', dir: 'desc' })).toEqual(['c', 'e', 'b', 'a', 'd']);
    expect(names({ key: 'results', dir: 'desc' })).toEqual(['c', 'e', 'b', 'a', 'd']);
  });

  it('starts a new column in its natural direction and flips the active one', () => {
    expect(nextProjectSort(DEFAULT_PROJECT_SORT, 'name')).toEqual({ key: 'name', dir: 'asc' });
    expect(nextProjectSort({ key: 'name', dir: 'asc' }, 'name')).toEqual({ key: 'name', dir: 'desc' });
    expect(nextProjectSort({ key: 'name', dir: 'desc' }, 'score')).toEqual({ key: 'score', dir: 'desc' });
  });

  it('does not modify the input', () => {
    const copy = [...data];
    sortProjects(data, { key: 'name', dir: 'desc' });
    expect(data).toEqual(copy);
  });
});

describe('project types in the UI', () => {
  const p = (name: string, type: 'component' | 'guidance' | undefined, status: 'green' | 'red' = 'red') => ({ name, owner: 'own', repo: name.toLowerCase(), status, type });
  const list = [p('Linter', 'component'), p('Radar', 'guidance', 'green'), p('Old', undefined)];
  const names = (filter: Partial<Parameters<typeof filterProjects>[1]>): string[] => filterProjects(list, { query: '', statuses: [], type: '', ...filter }).map((x) => x.name);

  it('filters the projects by type together with search and status', () => {
    expect(names({})).toEqual(['Linter', 'Radar', 'Old']);
    expect(names({ type: 'guidance' })).toEqual(['Radar']);
    expect(names({ type: 'component', statuses: ['green'] })).toEqual([]);
    expect(names({ query: 'OWN/lin' })).toEqual(['Linter']);
  });

  it('filters the projects by tag, ignoring case, and finds tags with the search text', () => {
    const tagged = [
      { name: 'A', owner: 'o', repo: 'a', status: 'green' as const, type: 'component' as const, tags: ['Portal Relaunch'] },
      { name: 'B', owner: 'o', repo: 'b', status: 'red' as const, type: 'tooling' as const, tags: ['Ops'] },
      { name: 'C', owner: 'o', repo: 'c', status: 'red' as const, type: 'tooling' as const },
    ];
    const pick = (filter: Partial<Parameters<typeof filterProjects>[1]>): string[] => filterProjects(tagged, { query: '', statuses: [], type: '', ...filter }).map((x) => x.name);
    expect(pick({ tag: 'portal relaunch' })).toEqual(['A']);
    expect(pick({ tag: 'Ops', statuses: ['green'] })).toEqual([]);
    expect(pick({ tag: '' })).toEqual(['A', 'B', 'C']);
    expect(pick({ query: 'relaunch' })).toEqual(['A']);
  });

  it('keeps the rule settings that apply to a type', () => {
    const settings = { rule1: { enabled: true }, rule5: { enabled: true } };
    const info = { rule1: {}, rule5: { projectTypes: ['component' as const] } };
    expect(Object.keys(rulesForType(settings, info, 'guidance'))).toEqual(['rule1']);
    expect(Object.keys(rulesForType(settings, info, 'component'))).toEqual(['rule1', 'rule5']);
    expect(Object.keys(rulesForType(settings, undefined, 'guidance'))).toHaveLength(2);
  });
});

describe('table row navigation', () => {
  const rowClick = (detail?: unknown): Event => ({ detail }) as unknown as Event;

  it('reads the target from the row of the row-click event', () => {
    expect(rowTarget(rowClick({ row: { dataset: { to: '/project/p' } } }))).toBe('/project/p');
  });

  it('is undefined for rows without a target or events without a row', () => {
    for (const detail of [{ row: { dataset: {} } }, { row: {} }, {}, undefined]) expect(rowTarget(rowClick(detail))).toBeUndefined();
  });
});

describe('stored project types', () => {
  it('loads data with a former type as untyped', async () => {
    const stored = { generatedAt: '', projects: [{ id: 'a', type: 'development' }, { id: 'b', type: 'component' }] };
    vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(url.includes('projects/') ? { id: 'a', type: 'development', runs: [] } : stored)));
    invalidateData();
    expect((await loadIndex()).projects.map((p) => p.type)).toEqual([undefined, 'component']);
    expect((await loadProject('a')).type).toBeUndefined();
    invalidateData();
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ generatedAt: '', rules: { rule5: { projectTypes: ['development'] }, rule1: { projectTypes: ['tooling'] } } })));
    expect((await loadRules()).rules).toEqual({ rule5: {}, rule1: { projectTypes: ['tooling'] } });
    invalidateData();
    vi.unstubAllGlobals();
  });
});

describe('figures of the variant, project and results pages', () => {
  const project = (id: string, runs: Partial<RunSummary>[]): ProjectSummary => ({
    id, name: id, platform: 'github', host: 'github.com', owner: 'o', repo: id, url: 'u',
    runs: runs.map((r) => summary([], r)),
  });
  const runs = flattenRuns([
    project('a', [{ at: '2026-03-01T00:00:00Z', variantId: 'strict', status: 'red', counts: { passed: 1, failed: 3, errors: 0, score: 25 } }, { at: '2026-01-01T00:00:00Z', variantId: undefined, status: 'green', counts: { passed: 4, failed: 0, errors: 0, score: 100 } }]),
    project('b', [{ at: '2026-02-01T00:00:00Z', variantId: 'strict', status: 'blue', counts: { passed: 3, failed: 1, errors: 0, score: 75 } }, { at: '2026-01-15T00:00:00Z', status: 'none', counts: { passed: 0, failed: 0, errors: 0 } }]),
  ]);

  it('finds the newest run of a variant, also per project; a run without variant is a default run', () => {
    expect(lastRunOfVariant(runs, 'strict')!.run.at).toBe('2026-03-01T00:00:00Z');
    expect(lastRunOfVariant(runs, 'strict', 'b')!.run.at).toBe('2026-02-01T00:00:00Z');
    expect(lastRunOfVariant(runs, 'default', 'a')!.run.at).toBe('2026-01-01T00:00:00Z');
    expect(lastRunOfVariant(runs, 'other')).toBeUndefined();
  });
  it('computes the key figures of the results dashboard', () => {
    expect(runKpis(runs)).toEqual({ runs: 4, first: Date.parse('2026-01-01T00:00:00Z'), last: Date.parse('2026-03-01T00:00:00Z'), projects: 2, passRate: 50, averageScore: 67, failed: 1 });
    expect(runKpis([])).toEqual({ runs: 0, projects: 0, passRate: 0, averageScore: 0, failed: 0 });
  });
  it('estimates the next test with the reusable variant and the checks of the project type', () => {
    const variant = (id: string, rules: string[]): VariantInfo => ({ id, name: id, infoTolerance: 0, optionalTolerance: 0, projects: [], counts: { mandatory: 0, optional: 0, informative: 0 }, rules: Object.fromEntries(rules.map((r) => [r, { enabled: true, config: {} }])) });
    const variants = [variant('default', ['rule1', 'rule4']), variant('strict', ['rule1', 'rule12', 'rule4'])];
    const info = { rule4: { title: '', description: '', prio: 1 as const, enabled: true, config: {}, projectTypes: ['component' as const] } };
    const next = { platform: 'github' as const, variantId: 'strict', type: 'component' as const };
    expect(nextRunApiCost(next, variants, info)).toBe(4);
    expect(nextRunApiCost({ ...next, type: 'guidance' }, variants, info)).toBe(3);
    expect(nextRunApiCost({ ...next, variantId: 'deleted' }, variants, info)).toBe(3);
    expect(nextRunApiCost({ ...next, platform: 'gitlab' }, variants, info)).toBeUndefined();
    expect(nextRunApiCost(next, undefined, info)).toBeUndefined();
    expect(knownVariantIds(variants)).toEqual(new Set(['default', 'strict']));
    expect(knownVariantIds(undefined)).toBeUndefined();
  });
});

describe('package.json import wizard (ADR-007)', () => {
  const projects = [
    { id: 'a', kind: 'dependencies' as const },
    { id: 'b', kind: 'dependencies' as const },
    { id: 'c', kind: 'devDependencies' as const },
  ];

  it('selects and clears a whole dependency type and reports all, some or none', () => {
    const deps = selectKind(projects, new Set(), 'dependencies', true);
    expect([...deps]).toEqual(['a', 'b']);
    expect(kindSelection(projects, deps, 'dependencies')).toBe('all');
    expect(kindSelection(projects, new Set(['a']), 'dependencies')).toBe('some');
    expect(kindSelection(projects, deps, 'devDependencies')).toBe('none');
    expect(kindSelection(projects, deps, 'peerDependencies')).toBe('none');
    const withDev = selectKind(projects, deps, 'devDependencies', true);
    expect([...selectKind(projects, withDev, 'dependencies', false)]).toEqual(['c']);
    expect([...deps]).toEqual(['a', 'b']);
  });

  it('collects the chosen tags without duplicates and flags invalid or too many', () => {
    expect(importTags(['sap-app', ' Team  Blue ', 'SAP-APP', ''])).toEqual({ tags: ['sap-app', 'Team Blue'], dropped: false });
    expect(importTags(['ok', 'a/b'])).toEqual({ tags: ['ok'], dropped: true });
    expect(importTags(Array.from({ length: 11 }, (_, i) => `t${i}`)).dropped).toBe(true);
    expect(importTags([])).toEqual({ tags: [], dropped: false });
  });
});
