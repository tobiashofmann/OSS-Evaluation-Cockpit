// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runEvaluation } from '../src/cli/evaluate';
import type { Progress, EvaluationEvent } from '../src/cli/evaluate';
import { deleteVariant, loadVariants, saveVariant, variantsDir } from '../src/cli/variants';
import type { IndexData, VariantsData } from '../src/core/results';
import { ConfigError } from '../src/core/validate';
import { readProjectFull } from './data-helpers';
import { fakeProvider, referenceConfig } from './helpers';

const config = await readFile('config/config.json', 'utf8');
const env = { token: 'x', gitlab_token: 'y' };
const repos = { repos: [{ name: 'A', type: 'component', owner: 'o', repo: 'a', description: 'Project A' }, { name: 'B', type: 'component', platform: 'gitlab', owner: 'g', repo: 'b' }] };
const A = 'github.com__o__a';
const B = 'gitlab.com__g__b';

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), 'cockpit-var-'));
  await writeFile(join(dir, 'config.json'), config);
  await writeFile(join(dir, 'repos.json'), JSON.stringify(repos));
  return { dir, configPath: join(dir, 'config.json'), reposPath: join(dir, 'repos.json'), outDir: join(dir, 'data'), env, providerFor: (r: { platform: 'github' | 'gitlab' }) => fakeProvider({}, {}, r.platform) };
}
const read = async <T>(path: string): Promise<T> => JSON.parse(await readFile(path, 'utf8')) as T;

describe('variant files', () => {
  it('saves, loads, lists and deletes variants', async () => {
    const s = await setup();
    const dir = variantsDir(s.configPath);
    expect((await loadVariants(dir, referenceConfig)).size).toBe(0);
    await saveVariant(dir, 'strict', { name: 'Strict', infoTolerance: 1, optionalTolerance: 0, rules: { rule8: { enabled: false } }, projects: [A] });
    await saveVariant(dir, 'lenient', { name: 'Lenient', infoTolerance: 3, optionalTolerance: 0, rules: {}, projects: [] });
    const loaded = await loadVariants(dir, referenceConfig);
    expect([...loaded.keys()]).toEqual(['lenient', 'strict']);
    expect(loaded.get('strict')).toMatchObject({ name: 'Strict', infoTolerance: 1, projects: [A] });
    expect(await deleteVariant(dir, 'strict')).toBe(true);
    expect(await deleteVariant(dir, 'strict')).toBe(false);
  });
  it.each(['yaml', 'yml'])('replaces a .%s file when the variant is saved, and deletes it', async (ext) => {
    const s = await setup();
    const dir = variantsDir(s.configPath);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, `strict.${ext}`), 'name: Strict\nrules: {}\n');
    await writeFile(join(dir, `other.${ext}`), 'name: Other\nrules: {}\n');
    const strict = (await loadVariants(dir, referenceConfig)).get('strict')!;
    await saveVariant(dir, 'strict', { ...strict, name: 'Renamed' });
    expect((await readdir(dir)).sort()).toEqual([`other.${ext}`, 'strict.json']);
    expect((await loadVariants(dir, referenceConfig)).get('strict')?.name).toBe('Renamed');
    expect(await deleteVariant(dir, 'other')).toBe(true);
    expect(await deleteVariant(dir, 'other')).toBe(false);
    expect(await readdir(dir)).toEqual(['strict.json']);
  });
  it('reports a variant file that cannot be removed', async () => {
    const s = await setup();
    const dir = variantsDir(s.configPath);
    // A folder in place of the file: removing it fails with another error than "not found".
    await mkdir(join(dir, 'strict.json'), { recursive: true });
    await expect(deleteVariant(dir, 'strict')).rejects.toThrow();
  });
  it('rejects an invalid variant file', async () => {
    const s = await setup();
    const dir = variantsDir(s.configPath);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'broken.json'), '{"name":"x","rules":{"nope":{}}}');
    await expect(loadVariants(dir, referenceConfig)).rejects.toBeInstanceOf(ConfigError);
  });
});

describe('runEvaluation with variants', () => {
  it('records the default variant, writes variants.json and keeps the description', async () => {
    const s = await setup();
    await runEvaluation(s);
    const data = await readProjectFull(s.outDir, A);
    expect(data.description).toBe('Project A');
    expect(data.history[0]).toMatchObject({ variantId: 'default', variantName: 'All Checks (Defaults)', infoTolerance: 3, optionalTolerance: 2 });
    const variants = await read<VariantsData>(join(s.outDir, 'variants.json'));
    expect(variants.variants).toHaveLength(1);
    expect(variants.variants[0]).toMatchObject({ id: 'default', builtin: true });
    expect(Object.keys(variants.variants[0]!.rules)).toEqual(Object.keys(referenceConfig.rules));
  });
  it('runs a variant for its linked projects with its overrides and tolerance', async () => {
    const s = await setup();
    await saveVariant(variantsDir(s.configPath), 'strict', { name: 'Strict', infoTolerance: 2, optionalTolerance: 0, rules: { rule8: { enabled: false }, rule5: { config: { licenses: ['GPL-3.0'] } } }, projects: [A] });
    const progress: Progress[] = [];
    const index = await runEvaluation({ ...s, variant: 'strict', concurrency: 1, onProgress: (p) => progress.push(p) });
    expect(progress.filter((p) => !p.rule)).toEqual([{ index: 1, total: 1, project: 'A', variantName: 'Strict' }]);
    const rules = progress.flatMap((p) => (p.rule ? [p.rule] : []));
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.map((r) => r.done)).toEqual(rules.map((_, i) => i));
    expect(rules.every((r) => r.total === rules.length)).toBe(true);
    expect(rules.map((r) => r.id)).not.toContain('rule8');
    const data = await readProjectFull(s.outDir, A);
    const run = data.history[0]!;
    expect(run).toMatchObject({ variantId: 'strict', infoTolerance: 2 });
    expect(run.results.find((r) => r.id === 'rule8')).toBeUndefined();
    expect(run.results.find((r) => r.id === 'rule5')?.result).toBe(false); // MIT is not in the variant's allow list
    expect(index.projects.map((p) => p.id)).toEqual([A]); // B has no result yet
    const variants = await read<VariantsData>(join(s.outDir, 'variants.json'));
    expect(variants.variants[1]).toMatchObject({ id: 'strict', projects: [A], infoTolerance: 2 });
  });
  it('--variant all runs default for everyone, then each variant for linked projects', async () => {
    const s = await setup();
    await saveVariant(variantsDir(s.configPath), 'strict', { name: 'Strict', infoTolerance: 0, optionalTolerance: 0, rules: {}, projects: [B] });
    await saveVariant(variantsDir(s.configPath), 'empty', { name: 'Empty', infoTolerance: 0, optionalTolerance: 0, rules: {}, projects: [] });
    const progress: Progress[] = [];
    await runEvaluation({ ...s, variant: 'all', onProgress: (p) => progress.push(p) });
    expect(progress.filter((p) => !p.rule).map((p) => `${p.index}/${p.total} ${p.project} ${p.variantName}`)).toEqual([
      '1/3 A All Checks (Defaults)', '2/3 B All Checks (Defaults)', '3/3 B Strict',
    ]);
  });
  it('reports detailed events per project and then no result line in the log', async () => {
    const s = await setup();
    const events: EvaluationEvent[] = [];
    const logs: string[] = [];
    await runEvaluation({ ...s, onlyProjects: [A], onEvent: (e) => events.push(e), log: (m) => logs.push(m) });
    expect(events[0]).toEqual({ type: 'run-start', projects: [{ project: 'A', variantName: 'All Checks (Defaults)' }] });
    expect(events[1]).toMatchObject({ type: 'project-start', index: 1, total: 1, project: 'A' });
    expect(events.at(-1)).toMatchObject({ type: 'project-done', project: 'A', counts: { passed: expect.any(Number) as number } });
    const finished = events.flatMap((e) => (e.type === 'rule' && ['passed', 'failed', 'error'].includes(e.rule.state) ? [e.rule.id] : []));
    expect(finished).toHaveLength((await readProjectFull(s.outDir, A)).history[0]!.results.length);
    expect(logs.filter((l) => l.startsWith(A))).toEqual([]);
  });
  it('limits a run to selected projects and keeps the other projects in the index', async () => {
    const s = await setup();
    await runEvaluation(s);
    const before = await readProjectFull(s.outDir, B);
    const index = await runEvaluation({ ...s, onlyProjects: [A], now: () => new Date('2030-01-01T00:00:00Z') });
    expect(index.projects.map((p) => p.id)).toEqual([A, B]);
    expect(index.projects[0]!.at).toBe('2030-01-01T00:00:00.000Z');
    expect((await readProjectFull(s.outDir, B)).history).toHaveLength(before.history.length);
  });
  it('requires tokens only for evaluated projects', async () => {
    const s = await setup();
    await expect(runEvaluation({ ...s, env: { token: 'x' } })).rejects.toThrow(/gitlab_token/);
    await expect(runEvaluation({ ...s, env: { token: 'x' }, onlyProjects: [A] })).resolves.toBeDefined();
  });
  it('runs an ad hoc selection and records it as adhoc', async () => {
    const s = await setup();
    await runEvaluation({ ...s, onlyProjects: [A], adHoc: { rules: { rule1: { enabled: false } }, infoTolerance: 4 } });
    const run = (await readProjectFull(s.outDir, A)).history[0]!;
    expect(run).toMatchObject({ variantId: 'adhoc', variantName: 'Ad Hoc Selection', infoTolerance: 4 });
    expect(run.results.find((r) => r.id === 'rule1')).toBeUndefined();
    const index = await read<IndexData>(join(s.outDir, 'index.json'));
    expect(index.projects[0]).toMatchObject({ variantId: 'adhoc' });
  });
  it('rejects unknown projects and variants and ad hoc runs without projects', async () => {
    const s = await setup();
    await expect(runEvaluation({ ...s, onlyProjects: ['nope'] })).rejects.toThrow(/Unknown project "nope"/);
    await expect(runEvaluation({ ...s, variant: 'ghost' })).rejects.toThrow(/Unknown variant "ghost"/);
    await expect(runEvaluation({ ...s, adHoc: { rules: {}, infoTolerance: 0 } })).rejects.toThrow(/at least one project/);
  });
});

describe('ad hoc settings', () => {
  it('stores the overrides with the run so it can be repeated or saved', async () => {
    const s = await setup();
    await runEvaluation({ ...s, onlyProjects: [A], adHoc: { rules: { rule1: { enabled: false }, rule15: { config: { min_days_old: 5 } } }, infoTolerance: 1 } });
    const run = (await readProjectFull(s.outDir, A)).history[0]!;
    expect(run.settings).toEqual({ rule1: { enabled: false }, rule15: { config: { min_days_old: 5 } } });
    await runEvaluation({ ...s, onlyProjects: [A] });
    expect((await readProjectFull(s.outDir, A)).history[0]!.settings).toBeUndefined();
  });
});
