// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runEvaluation } from '../src/cli/evaluate';
import { addRun, deleteRun, formatJson, legacyProjectIds, migrateProject, readRun, readSummary, removeProject } from '../src/cli/storage';
import { RUN_ID_PATTERN, countResults, failedTypeCounts, legacyToNew, runIdFor, summarize, toDetail } from '../src/core/results';
import type { HistoryEntry, ProjectData, ProjectSummary } from '../src/core/results';
import { ConfigError, parseConfigText, validateConfigData } from '../src/core/validate';
import { DataError } from '../src/core/errors';
import { servedFile, writeFileAtomic } from '../src/cli/files';
import { readProjectFull, readSummaryFile } from './data-helpers';
import { fakeProvider } from './helpers';

const entry = (at: string, over: Partial<HistoryEntry> = {}): HistoryEntry => {
  const results = [
    { id: 'rule1', title: 'T1', description: 'D1', prio: 1 as const, result: false },
    { id: 'rule2', title: 'T2', description: 'D2', prio: 2 as const, result: true },
    { id: 'rule3', title: 'T3', description: 'D3', prio: 3 as const, result: false, error: 'HTTP 403' },
  ];
  return { at, status: 'red', counts: countResults(results), results, variantId: 'default', variantName: 'All Checks (Defaults)', infoTolerance: 0, ...over };
};
const meta = { id: 'github.com__o__a', name: 'A', platform: 'github' as const, host: 'github.com', owner: 'o', repo: 'a', url: 'https://github.com/o/a' };
const summary0: ProjectSummary = { ...meta, runs: [] };
const tmp = (): Promise<string> => mkdtemp(join(tmpdir(), 'cockpit-store-'));

describe('run ids and conversion helpers', () => {
  it('builds file-safe ids and resolves collisions', () => {
    const id = runIdFor('2026-11-04T14:50:58.017Z', 'sdtr-flavor', new Set());
    expect(id).toBe('20261104T145058Z-sdtr-flavor');
    expect(RUN_ID_PATTERN.test(id)).toBe(true);
    expect(runIdFor('2026-11-04T14:50:58Z', undefined, new Set())).toBe('20261104T145058Z-default');
    expect(runIdFor('2026-11-04T14:50:58Z', 'v', new Set(['20261104T145058Z-v', '20261104T145058Z-v-2']))).toBe('20261104T145058Z-v-3');
    for (const bad of ['../x', '20261104T145058Z', 'x-default', '20261104T145058Z-Bad', '20261104T145058Z-a/b']) expect(RUN_ID_PATTERN.test(bad), bad).toBe(false);
  });
  it('summarizes failed rules and stores slim results', () => {
    const e = entry('2026-01-01T00:00:00Z', { settings: { rule1: { enabled: true } } });
    expect(summarize(e, 'id1')).toMatchObject({ id: 'id1', status: 'red', failed: [{ id: 'rule1', prio: 1 }, { id: 'rule3', prio: 3 }], variantId: 'default' });
    expect(summarize(e, 'id1').counts.score).toBe(33);
    expect(summarize({ ...e, results: [] }, 'i').counts).not.toHaveProperty('score');
    expect(summarize({ ...e, error: 'x', variantId: undefined, variantName: undefined, infoTolerance: undefined }, 'i')).toMatchObject({ error: 'x' });
    expect(toDetail(e, 'id1')).toEqual({
      id: 'id1', settings: { rule1: { enabled: true } },
      results: [{ id: 'rule1', prio: 1, result: false }, { id: 'rule2', prio: 2, result: true }, { id: 'rule3', prio: 3, result: false, error: 'HTTP 403' }],
    });
    expect(toDetail({ ...e, results: [{ ...e.results[0]!, reason: { text: 'r' } }] }, 'i').results).toEqual([{ id: 'rule1', prio: 1, result: false, reason: { text: 'r' } }]);
    expect(failedTypeCounts(summarize(e, 'i'))).toEqual({ mandatory: 1, optional: 0, informative: 1 });
  });
  it('converts a legacy file deterministically, newest first', () => {
    const legacy: ProjectData = { ...meta, description: 'd', history: [entry('2026-02-01T00:00:00Z'), entry('2026-01-01T00:00:00Z'), entry('2026-01-01T00:00:00Z')] };
    const a = legacyToNew(legacy);
    expect(a.summary.runs.map((r) => r.id)).toEqual(['20260201T000000Z-default', '20260101T000000Z-default-2', '20260101T000000Z-default']);
    expect(a.summary.description).toBe('d');
    expect([...a.details.keys()].sort()).toEqual(a.summary.runs.map((r) => r.id).sort());
    expect(legacyToNew(legacy).summary).toEqual(a.summary);
  });
});

describe('formatJson', () => {
  it('keeps valid JSON and puts small flat objects on one line', () => {
    const value = { id: 'a', counts: { passed: 1, failed: 2 }, failed: [{ id: 'rule1', prio: 1 }, { id: 'rule2', prio: 2 }], empty: [], none: {}, text: 'a "quoted": value, with comma', nested: { list: [1, 2], deep: { x: 1 } }, skip: undefined };
    const text = formatJson(value);
    expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(value)));
    expect(text).toContain('"counts": { "passed": 1, "failed": 2 }');
    expect(text).toContain('{ "id": "rule1", "prio": 1 },');
    expect(text.split('\n').length).toBeLessThan(JSON.stringify(value, null, 2).split('\n').length);
    expect(formatJson(null)).toBe('null');
    expect(formatJson('x')).toBe('"x"');
  });
  it('does not break strings that look like JSON syntax', () => {
    const tricky = { a: 'x":1,"y', b: '},{' };
    expect(JSON.parse(formatJson(tricky))).toEqual(tricky);
  });
});

describe('storage layer', () => {
  it('writes one file per run and a small summary, newest first', async () => {
    const out = await tmp();
    let s = summary0;
    for (const day of ['01', '02', '03']) {
      const line = await addRun(out, s, entry(`2026-01-${day}T00:00:00Z`));
      s = { ...s, runs: [line, ...s.runs] };
    }
    const stored = await readSummary(out, meta.id);
    expect(stored!.runs.map((r) => r.at.slice(0, 10))).toEqual(['2026-01-03', '2026-01-02', '2026-01-01']);
    expect((await readdir(join(out, 'projects', meta.id, 'runs'))).sort()).toEqual(stored!.runs.map((r) => `${r.id}.json`).sort());
    expect((await readRun(out, meta.id, stored!.runs[0]!.id))!.results).toHaveLength(3);
    expect(await readRun(out, meta.id, '../x')).toBeUndefined();
    expect(await readRun(out, meta.id, '20990101T000000Z-default')).toBeUndefined();
    // Slim storage: a run file stays small because titles and descriptions are not repeated.
    expect((await stat(join(out, 'projects', meta.id, 'runs', `${stored!.runs[0]!.id}.json`))).size).toBeLessThan(700);
  });
  it('keeps at most maxRuns runs and deletes the older files', async () => {
    const out = await tmp();
    let s = summary0;
    for (let i = 1; i <= 5; i++) {
      const line = await addRun(out, s, entry(`2026-01-0${i}T00:00:00Z`), 3);
      s = { ...s, runs: [line, ...s.runs].slice(0, 3) };
    }
    const stored = await readSummary(out, meta.id);
    expect(stored!.runs).toHaveLength(3);
    expect(await readdir(join(out, 'projects', meta.id, 'runs'))).toHaveLength(3);
  });
  it('deletes a single run and reports unknown ones', async () => {
    const out = await tmp();
    const l1 = await addRun(out, summary0, entry('2026-01-01T00:00:00Z'));
    const l2 = await addRun(out, { ...summary0, runs: [l1] }, entry('2026-01-02T00:00:00Z'));
    expect(await deleteRun(out, meta.id, l1.id)).toBe(true);
    expect((await readSummary(out, meta.id))!.runs.map((r) => r.id)).toEqual([l2.id]);
    expect(await readRun(out, meta.id, l1.id)).toBeUndefined();
    expect(await deleteRun(out, meta.id, l1.id)).toBe(false);
    expect(await deleteRun(out, meta.id, '../x')).toBe(false);
    expect(await deleteRun(out, 'github.com__o__ghost', l2.id)).toBe(false);
  });
  it('migrates a legacy file once and removes it with the project', async () => {
    const out = await tmp();
    await mkdir(join(out, 'projects'), { recursive: true });
    const legacy: ProjectData = { ...meta, history: [entry('2026-02-01T00:00:00Z'), entry('2026-01-01T00:00:00Z')] };
    await writeFile(join(out, 'projects', `${meta.id}.json`), JSON.stringify(legacy));
    expect(await legacyProjectIds(out)).toEqual([meta.id]);
    const first = await readSummary(out, meta.id); // reading migrates
    expect(first!.runs).toHaveLength(2);
    expect(await legacyProjectIds(out)).toEqual([]);
    expect(await migrateProject(out, meta.id)).toBe(false); // idempotent
    expect((await readProjectFull(out, meta.id)).history.map((h) => h.at)).toEqual(['2026-02-01T00:00:00Z', '2026-01-01T00:00:00Z']);
    await removeProject(out, meta.id);
    expect(await readSummary(out, meta.id)).toBeUndefined();
    expect(await legacyProjectIds(join(out, 'missing'))).toEqual([]);
  });
});

describe('evaluation writes the new layout and honors retention', () => {
  const configText = readFile('config/config.json', 'utf8');
  it('keeps every run by default and prunes with retention.maxRunsPerProject', async () => {
    const dir = await tmp();
    const cfg = JSON.parse(await configText) as Record<string, unknown>;
    await writeFile(join(dir, 'config.json'), JSON.stringify(cfg));
    await writeFile(join(dir, 'repos.json'), JSON.stringify({ repos: [{ name: 'A', type: 'component', owner: 'o', repo: 'a' }] }));
    const opts = { configPath: join(dir, 'config.json'), reposPath: join(dir, 'repos.json'), outDir: join(dir, 'data'), env: { token: 'x' }, providerFor: () => fakeProvider() };
    let t = 0;
    const now = () => new Date(Date.UTC(2026, 5, 1, 0, 0, t++));
    for (let i = 0; i < 4; i++) await runEvaluation({ ...opts, now });
    expect((await readSummaryFile(opts.outDir, 'github.com__o__a')).runs).toHaveLength(4);
    await writeFile(join(dir, 'config.json'), JSON.stringify({ ...cfg, retention: { maxRunsPerProject: 2 } }));
    await runEvaluation({ ...opts, now });
    expect((await readSummaryFile(opts.outDir, 'github.com__o__a')).runs).toHaveLength(2);
    expect(await readdir(join(opts.outDir, 'projects', 'github.com__o__a', 'runs'))).toHaveLength(2);
  });
  it('validates the retention setting', () => {
    const base = parseConfigText(JSON.stringify(JSON.parse('{}')), 'x');
    expect(base).toEqual({});
    return configText.then((text) => {
      const cfg = JSON.parse(text) as Record<string, unknown>;
      expect(validateConfigData({ ...cfg, retention: { maxRunsPerProject: 10 } }).retention).toEqual({ maxRunsPerProject: 10 });
      expect(() => validateConfigData({ ...cfg, retention: { maxRunsPerProject: 0 } })).toThrow(ConfigError);
      expect(() => validateConfigData({ ...cfg, retention: {} })).toThrow(ConfigError);
    });
  });
});

describe('damaged result files', () => {
  const damaged = '<<<<<<< HEAD\n{"runs":[]}\n';
  const withSummary = async (text: string) => {
    const out = await tmp();
    await mkdir(join(out, 'projects', meta.id), { recursive: true });
    await writeFile(join(out, 'projects', meta.id, 'index.json'), text);
    return out;
  };

  it('are reported with their path instead of being read as missing', async () => {
    for (const text of [damaged, '{}', 'null', '{"runs":{}}']) {
      const out = await withSummary(text);
      await expect(readSummary(out, meta.id), text).rejects.toThrow(DataError);
      await expect(readSummary(out, meta.id), text).rejects.toThrow(join('projects', meta.id, 'index.json'));
    }
    const out = await tmp();
    await mkdir(join(out, 'projects'), { recursive: true });
    for (const text of ['{broken', '{}']) {
      await writeFile(join(out, 'projects', `${meta.id}.json`), text);
      await expect(readSummary(out, meta.id), text).rejects.toThrow(DataError);
    }
  });
  it('passes on other read errors', async () => {
    const out = await tmp();
    await mkdir(join(out, 'projects', meta.id, 'index.json'), { recursive: true });
    await expect(readSummary(out, meta.id)).rejects.toMatchObject({ code: 'EISDIR' });
  });
  it('stop an evaluation before the first API call and stay unchanged', async () => {
    const dir = await tmp();
    await writeFile(join(dir, 'config.json'), await readFile('config/config.json', 'utf8'));
    await writeFile(join(dir, 'repos.json'), JSON.stringify({ repos: [{ name: 'B', type: 'component', owner: 'o', repo: 'b' }, { name: 'A', type: 'component', owner: 'o', repo: 'a' }] }));
    const out = join(dir, 'data');
    await mkdir(join(out, 'projects', meta.id), { recursive: true });
    await writeFile(join(out, 'projects', meta.id, 'index.json'), damaged);
    let providers = 0;
    // Also if the damaged project is not part of the run: the index needs its summary.
    for (const onlyProjects of [undefined, ['github.com__o__b']]) {
      const run = runEvaluation({ configPath: join(dir, 'config.json'), reposPath: join(dir, 'repos.json'), outDir: out, env: { token: 'x' }, onlyProjects, providerFor: () => (providers++, fakeProvider()) });
      await expect(run).rejects.toThrow(DataError);
    }
    expect(providers).toBe(0);
    expect(await readFile(join(out, 'projects', meta.id, 'index.json'), 'utf8')).toBe(damaged);
    expect(await readdir(out)).toEqual(['projects']);
    expect(await readdir(join(out, 'projects'))).toEqual([meta.id]);
  });
});

describe('atomic writes', () => {
  it('allows parallel writes of one file and leaves no temp files', async () => {
    const out = await tmp();
    const path = join(out, 'a.json');
    await Promise.all(Array.from({ length: 20 }, (_, i) => writeFileAtomic(path, `${i}`)));
    expect(await readdir(out)).toEqual(['a.json']);
    expect(Number(await readFile(path, 'utf8'))).toBeGreaterThanOrEqual(0);
  });
  it('removes the temp file if the target cannot be replaced', async () => {
    const out = await tmp();
    await mkdir(join(out, 'folder', 'inside'), { recursive: true });
    await expect(writeFileAtomic(join(out, 'folder'), 'x')).rejects.toThrow();
    expect(await readdir(out)).toEqual(['folder']);
  });
});

describe('servedFile', () => {
  it('finds files inside the folder only', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cockpit-served-'));
    for (const name of ['data', 'data/a b', 'data-old']) await mkdir(join(dir, name));
    for (const name of ['data/index.json', 'data/a b/x.json', 'data-old/secret.json', 'secret.json']) await writeFile(join(dir, name), '{}');
    const data = join(dir, 'data');
    expect(servedFile(data, '/index.json?t=1')).toBe(join(data, 'index.json'));
    expect(servedFile(data, '/a%20b/x.json')).toBe(join(data, 'a b/x.json'));
    for (const url of ['/../data-old/secret.json', '/%2e%2e%2fdata-old/secret.json', '/../secret.json', '/', '/a%20b', '/missing.json', '/%E0', '/%00']) expect(servedFile(data, url), url).toBeUndefined();
  });
});
