// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { GitHubProvider, githubClient } from '../src/providers/github';
import { GitLabProvider, gitlabClient } from '../src/providers/gitlab';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyDefaults, runEvaluation } from '../src/cli/evaluate';
import { UsageError, parseArgs, parseParallel } from '../src/cli/main';
import { countResults, projectId } from '../src/core/results';
import { readProjectFull } from './data-helpers';
import { ConfigError } from '../src/core/validate';
import { HttpError } from '../src/core/errors';
import { fakeProvider, referenceConfig } from './helpers';
import type { IndexData, RulesData } from '../src/core/results';

const config = await readFile('config/config.json', 'utf8');
const setup = async (repos: unknown, cfg: string = config) => {
  const dir = await mkdtemp(join(tmpdir(), 'cockpit-'));
  await writeFile(join(dir, 'config.json'), cfg);
  await writeFile(join(dir, 'repos.json'), JSON.stringify(repos));
  return { dir, configPath: join(dir, 'config.json'), reposPath: join(dir, 'repos.json'), outDir: join(dir, 'data') };
};
const env = { token: 'x', gitlab_token: 'y' };
const repos = { repos: [{ name: 'A', type: 'component', owner: 'o', repo: 'a' }, { name: 'B', type: 'component', platform: 'gitlab', owner: 'g/s', repo: 'b' }] };

describe('runEvaluation', () => {
  it('goes on with the next project and writes the index when a GitLab host cannot be reached', async () => {
    const s = await setup({ repos: ['a', 'b', 'c'].map((repo) => ({ name: repo, type: 'component', platform: 'gitlab', owner: 'o', repo })) });
    const unreachable = new GitLabProvider('o', 'b', gitlabClient('t', 'https://gitlab.com', { fetch: async () => { throw new TypeError('fetch failed'); } }));
    const index = await runEvaluation({ ...s, env, providerFor: (r: { repo: string }) => (r.repo === 'b' ? unreachable : fakeProvider({}, {}, 'gitlab')) });
    expect(index.projects.map((p) => [p.name, p.status === 'none'])).toEqual([['a', false], ['b', true], ['c', false]]);
    expect((await readProjectFull(s.outDir, 'gitlab.com__o__b')).history[0]!.error).toContain('HTTP 503');
  });
  it('goes on with the next project when one does not answer', async () => {
    const s = await setup({ repos: [{ name: 'Silent', type: 'component', owner: 'o', repo: 'silent' }, { name: 'A', type: 'component', owner: 'o', repo: 'a' }] });
    const silent = new GitHubProvider('o', 'silent', githubClient('t', 'https://github.com', { throttle: false, timeoutMs: 20, fetch: () => new Promise<Response>(() => undefined) }));
    const index = await runEvaluation({ ...s, env, providerFor: (r: { repo: string }) => (r.repo === 'silent' ? silent : fakeProvider()) });
    expect(index.projects.map((p) => [p.name, p.status === 'none'])).toEqual([['Silent', true], ['A', false]]);
    expect((await readProjectFull(s.outDir, 'github.com__o__silent')).history[0]!.error).toContain('No complete answer');
  });
  it('checks the license of components only, and the rules for code also of tooling', async () => {
    const s = await setup({ repos: [{ name: 'Tool', type: 'tooling', owner: 'o', repo: 'tool' }, { name: 'Lib', type: 'component', owner: 'o', repo: 'lib' }] });
    await runEvaluation({ ...s, env, providerFor: (r: { platform: 'github' | 'gitlab' }) => fakeProvider({}, {}, r.platform) });
    const ids = async (repo: string): Promise<string[]> => (await readProjectFull(s.outDir, `github.com__o__${repo}`)).history[0]!.results.map((r) => r.id);
    const tool = await ids('tool');
    expect(tool).not.toContain('rule5');
    // rule33 also applies, but is skipped without an npm package.
    for (const id of ['rule18', 'rule20', 'rule39']) expect(tool).toContain(id);
    expect(await ids('lib')).toContain('rule5');
  });
  it('skips rules that are not for the project type and stores the type', async () => {
    const s = await setup({ repos: [{ name: 'Guide', type: 'guidance', owner: 'o', repo: 'a' }] });
    const index = await runEvaluation({ ...s, env, providerFor: (r: { platform: 'github' | 'gitlab' }) => fakeProvider({}, {}, r.platform) });
    expect(index.projects[0]).toMatchObject({ type: 'guidance' });
    const project = await readProjectFull(s.outDir, 'github.com__o__a');
    const ids = project.history[0]!.results.map((r) => r.id);
    expect(ids).toContain('rule1');
    for (const id of ['rule5', 'rule17', 'rule20', 'rule21', 'rule33', 'rule39']) expect(ids).not.toContain(id);
  });
  it('writes index and per-project files and appends history on a second run', async () => {
    const s = await setup(repos);
    const times = ['2026-06-01T00:00:00Z', '2026-06-08T00:00:00Z'];
    let call = 0;
    const opts = { ...s, env, now: () => new Date(times[Math.floor(call / 10)] ?? times[1]!), providerFor: (r: { platform: 'github' | 'gitlab' }) => fakeProvider({}, {}, r.platform) };
    const first = await runEvaluation({ ...opts, now: () => new Date(times[0]!) });
    expect(first.projects.map((p) => p.id)).toEqual(['github.com__o__a', 'gitlab.com__g__s__b']);
    call = 10;
    await runEvaluation({ ...opts, now: () => new Date(times[1]!) });
    const data = await readProjectFull(s.outDir, 'github.com__o__a');
    expect(data.history.map((h) => h.at)).toEqual(['2026-06-08T00:00:00.000Z', '2026-06-01T00:00:00.000Z']);
    expect(data.history[0]!.results.length).toBeGreaterThan(10);
    expect(data.history[0]!.results.every((r) => r.id !== 'rule9' || data.platform === 'github')).toBe(true);
    const index = JSON.parse(await readFile(join(s.outDir, 'index.json'), 'utf8')) as IndexData;
    expect(index.projects).toHaveLength(2);
    const rules = JSON.parse(await readFile(join(s.outDir, 'rules.json'), 'utf8')) as RulesData;
    expect(Object.keys(rules.rules)).toEqual(Object.keys(referenceConfig.rules));
  });
  it('records an unreachable project once and continues with the others', async () => {
    const s = await setup(repos);
    const logs: string[] = [];
    const providerFor = (r: { owner: string }) =>
      r.owner === 'o' ? fakeProvider({ getProject: () => Promise.reject(new HttpError(404)) }) : fakeProvider({}, {}, 'gitlab');
    const index = await runEvaluation({ ...s, env, providerFor, log: (m) => logs.push(m) });
    expect(index.projects[0]).toMatchObject({ status: 'none' });
    expect(index.projects[1]!.status).not.toBe('none');
    expect(logs.some((l) => l.includes('404'))).toBe(true);
    const data = await readProjectFull(s.outDir, 'github.com__o__a');
    expect(data.history[0]).toMatchObject({ results: [], error: expect.stringContaining('404') });
  });
  it('stops before it writes results when a host rejects its token', async () => {
    const s = await setup(repos);
    const rejected = () => fakeProvider({ getProject: () => Promise.reject(new HttpError(401)) });
    const run = runEvaluation({ ...s, env, providerFor: (r: { platform: string }) => (r.platform === 'gitlab' ? rejected() : fakeProvider()) });
    await expect(run).rejects.toThrow(/https:\/\/gitlab\.com rejected the token "gitlab_token" \(HTTP 401\)/);
    await expect(run).rejects.toBeInstanceOf(ConfigError);
    await expect(readFile(join(s.outDir, 'projects/github.com__o__a/index.json'), 'utf8')).rejects.toThrow(/ENOENT/);
  });
  it('reports the projects that could not be read', async () => {
    const s = await setup(repos);
    const results: (string | undefined)[] = [];
    const providerFor = (r: { owner: string }) => (r.owner === 'o' ? fakeProvider({ getProject: () => Promise.reject(new HttpError(503)) }) : fakeProvider({}, {}, 'gitlab'));
    await runEvaluation({ ...s, env, providerFor, onResult: (r) => results.push(r.error) });
    expect(results).toEqual([expect.stringContaining('HTTP 503'), undefined]);
  });
  it('fails before any API call on invalid config or missing tokens', async () => {
    let called = false;
    const providerFor = () => ((called = true), fakeProvider());
    const bad = await setup(repos, '{"rules":{}}');
    await expect(runEvaluation({ ...bad, env, providerFor })).rejects.toBeInstanceOf(ConfigError);
    const s = await setup(repos);
    await expect(runEvaluation({ ...s, env: {}, providerFor })).rejects.toThrow(/token/);
    expect(called).toBe(false);
  });
  it('loads plugin rules from config-listed module paths and warns about unimplemented config entries', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cockpit-plugin-'));
    await writeFile(join(dir, 'my-rule.mjs'), "export default { id: 'my-rule', platforms: ['github'], async run() { return true; } };\n");
    const cfg = JSON.parse(config) as { rules: Record<string, unknown>; pluginRules?: string[] };
    cfg.pluginRules = ['./my-rule.mjs'];
    cfg.rules['my-rule'] = { enabled: true, prio: 2, title: 'Mine', description: 'plugin rule', config: {} };
    cfg.rules['ghost'] = { enabled: true, prio: 2, title: 'Ghost', description: 'no implementation', config: {} };
    await writeFile(join(dir, 'config.json'), JSON.stringify(cfg));
    await writeFile(join(dir, 'repos.json'), JSON.stringify({ repos: [{ name: 'A', type: 'component', owner: 'o', repo: 'a' }] }));
    const logs: string[] = [];
    await runEvaluation({ configPath: join(dir, 'config.json'), reposPath: join(dir, 'repos.json'), outDir: join(dir, 'data'), env, providerFor: () => fakeProvider(), log: (m) => logs.push(m) });
    const data = await readProjectFull(join(dir, 'data'), 'github.com__o__a');
    expect(data.history[0]!.results.find((r) => r.id === 'my-rule')).toMatchObject({ result: true });
    expect(logs.some((l) => l.includes('ghost'))).toBe(true);
  });
  it('applies repos.json defaults and honors disabledRules', async () => {
    const s = await setup({ repos: [{ name: 'A', type: 'component', owner: 'o', repo: 'a', disabledRules: ['rule1'], default: { rule2: { result: true } } }] });
    await runEvaluation({ ...s, env, providerFor: () => fakeProvider() });
    const data = await readProjectFull(s.outDir, 'github.com__o__a');
    const results = data.history[0]!.results;
    expect(results.find((r) => r.id === 'rule1')).toBeUndefined();
    expect(results.find((r) => r.id === 'rule2')?.result).toBe(true);
  });
});

describe('result helpers', () => {
  it('applyDefaults overrides result and drops the error', () => {
    const base = { id: 'rule1', title: 't', description: 'd', prio: 1 as const };
    const out = applyDefaults([{ ...base, result: false, error: 'x', reason: { text: 'why' } }, { ...base, id: 'rule2', result: false }], { rule1: { result: true } });
    expect(out[0]).toEqual({ ...base, result: true });
    expect(out[1]!.result).toBe(false);
    expect(applyDefaults(out, undefined)).toBe(out);
  });
  it('builds stable project ids and counts results', () => {
    expect(projectId('GitLab.com', 'G/Sub', 'P')).toBe('gitlab.com__g__sub__p');
    const r = { id: 'a', title: '', description: '', prio: 1 as const };
    expect(countResults([{ ...r, result: true }, { ...r, result: false, error: 'e' }, { ...r, result: false }])).toEqual({ passed: 1, failed: 2, errors: 1 });
  });
  it('parses CLI arguments', () => {
    expect(parseArgs(['--config', 'a.json', '--out', 'd'])).toEqual({ config: 'a.json', out: 'd' });
    expect(() => parseArgs(['--config'])).toThrow(/Usage/);
    expect(() => parseArgs(['config', 'x'])).toThrow(/Usage/);
    expect(() => parseArgs(['config', 'x'])).toThrow(UsageError);
    expect(() => parseArgs(['--onyl', 'a'])).toThrow(/Usage.*--onyl/);
    expect(parseArgs(['--quiet', '--parallel', '2'])).toEqual({ quiet: 'true', parallel: '2' });
    expect(parseParallel(undefined)).toBeUndefined();
    expect(parseParallel('8')).toBe(8);
    for (const bad of ['0', '-1', '1.5', 'x']) expect(() => parseParallel(bad)).toThrow(/--parallel/);
  });
});
