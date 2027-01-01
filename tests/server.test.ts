// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Server } from 'node:http';
import { mkdtemp, readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app';
import { formatJson } from '../src/cli/storage';
import type { IndexData, ProjectSummary, VariantsData } from '../src/core/results';
import { fakeProvider } from './helpers';
import { readProjectFull } from './data-helpers';

const config = await readFile('config/config.json', 'utf8');
let server: Server | undefined;
afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())));

async function start(
  initialRepos: unknown[] = [{ name: 'Existing', type: 'component', owner: 'o', repo: 'existing' }],
  /** The evaluation does not read a project before this resolves, so a test can act while a job runs. */
  gate: Promise<void> = Promise.resolve(),
  /** Fake npm registry for the package.json import. */
  registry?: typeof fetch,
) {
  const dir = await mkdtemp(join(tmpdir(), 'cockpit-srv-'));
  await mkdir(join(dir, 'data'), { recursive: true });
  await writeFile(join(dir, 'config.json'), config);
  await writeFile(join(dir, 'repos.json'), JSON.stringify({ repos: initialRepos }));
  const app = createApp({
    configPath: join(dir, 'config.json'), reposPath: join(dir, 'repos.json'), dataDir: join(dir, 'data'), distDir: join(dir, 'nodist'),
    env: { token: 'x', gitlab_token: 'y' },
    fetch: registry,
    providerFor: (r) => {
      const provider = fakeProvider({}, {}, r.platform);
      return { ...provider, getProject: async () => (await gate, provider.getProject()) };
    },
  });
  await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
  const port = (server!.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const text = await res.text();
    // Responses are asserted loosely in these tests.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: res.status, body: text ? (JSON.parse(text) as Record<string, any>) : {} };
  };
  const waitJob = async (id: string) => {
    for (let i = 0; i < 100; i++) {
      const { body } = await call('GET', `/api/jobs/${id}`);
      if (body.status !== 'running') return body;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error('job did not finish');
  };
  const readJson = async <T>(file: string): Promise<T> => JSON.parse(await readFile(join(dir, file), 'utf8')) as T;
  return { dir, base, call, waitJob, readJson };
}

describe('security', () => {
  it('rejects foreign hosts, foreign origins and non-JSON bodies', async () => {
    const s = await start();
    expect((await s.call('GET', '/api/capabilities')).body).toEqual({ write: true, flavor: 'server' });
    expect((await s.call('POST', '/api/projects', { type: 'component', url: 'https://github.com/a/b' }, { origin: 'https://evil.example' })).status).toBe(403);
    // Sandboxed pages and file:// send "null"; that is not a URL and must be refused, not crash the handler.
    for (const origin of ['null', 'file://']) {
      expect((await s.call('POST', '/api/projects', { type: 'component', url: 'https://github.com/a/b' }, { origin })).body, origin).toMatchObject({ error: 'forbidden-origin' });
    }
    const res = await fetch(`${s.base}/api/projects`, { method: 'POST', headers: { 'content-type': 'text/plain', host: `127.0.0.1:${new URL(s.base).port}` }, body: 'x' });
    expect(res.status).toBe(415);
    const bad = await fetch(`${s.base}/api/projects`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{nope' });
    expect(bad.status).toBe(400);
    expect((await s.call('GET', '/api/nothing')).status).toBe(404);
  });
  it('reports invalid requests as such and not as a server error', async () => {
    const s = await start();
    expect(await s.call('POST', '/api/variants', { name: 'x'.repeat(300_000) })).toMatchObject({ status: 413, body: { error: 'too-large' } });
    expect(await s.call('DELETE', '/api/projects/%E0')).toMatchObject({ status: 400, body: { error: 'bad-request' } });
  });
  it('validates ids so paths cannot escape', async () => {
    const s = await start();
    expect((await s.call('DELETE', '/api/projects/..%2F..%2Fetc')).status).toBe(400);
    expect((await s.call('PUT', '/api/variants/..%2Fx', { name: 'x' })).status).toBe(400);
    expect((await s.call('POST', '/api/evaluate', { projectIds: ['../x'] })).status).toBe(400);
    expect((await s.call('POST', '/api/evaluate', { variantId: '../x' })).status).toBe(400);
  });
});

describe('data folder at the start', () => {
  const repo = (name: string): Record<string, string> => ({ name, type: 'component', owner: 'o', repo: name });

  it('lists the projects of repos.json as not evaluated if there are no results yet', async () => {
    const s = await start([{ ...repo('one'), tags: ['shop'] }, repo('two')]);
    const index = (await s.call('GET', '/data/index.json')).body;
    expect(index.projects).toMatchObject([{ name: 'one', status: 'none', tags: ['shop'] }, { name: 'two', status: 'none' }]);
    expect(Object.keys((await s.call('GET', '/data/rules.json')).body.rules)).toContain('rule1');
    expect((await s.call('GET', '/data/projects/github.com__o__one/index.json')).body.runs).toEqual([]);
  });

  it('keeps existing results and adds only projects that are missing', async () => {
    const s = await start([repo('one')]);
    const { body } = await s.call('POST', '/api/evaluate', { projectIds: ['github.com__o__one'] });
    await s.waitJob(String(body.id ?? body.jobId));
    const before = await s.readJson<ProjectSummary>('data/projects/github.com__o__one/index.json');
    expect(before.runs).toHaveLength(1);
    await writeFile(join(s.dir, 'repos.json'), JSON.stringify({ repos: [repo('one'), repo('two')] }));
    const again = createApp({ configPath: join(s.dir, 'config.json'), reposPath: join(s.dir, 'repos.json'), dataDir: join(s.dir, 'data'), distDir: join(s.dir, 'nodist'), env: {} });
    const second = await new Promise<Server>((done) => { const srv = again.listen(0, '127.0.0.1', () => done(srv)); });
    try {
      const index = await fetch(`http://127.0.0.1:${(second.address() as { port: number }).port}/data/index.json`).then((r) => r.json()) as IndexData;
      expect(index.projects.map((p) => [p.name, p.status !== 'none'])).toEqual([['one', true], ['two', false]]);
      expect(await s.readJson('data/projects/github.com__o__one/index.json')).toEqual(before);
    } finally {
      await new Promise((done) => second.close(done));
    }
  });
});

describe('rules.json at the start', () => {
  it('follows changes of the config, and is not written without one', async () => {
    const s = await start();
    await s.call('GET', '/data/rules.json'); // waits until the data folder is prepared
    const file = join(s.dir, 'data/rules.json');
    const restart = async (): Promise<string> => {
      const app = createApp({ configPath: join(s.dir, 'config.json'), reposPath: join(s.dir, 'repos.json'), dataDir: join(s.dir, 'data'), distDir: join(s.dir, 'nodist'), env: {}, now: () => new Date('2030-01-01T00:00:00Z') });
      const srv = await new Promise<Server>((done) => { const x = app.listen(0, '127.0.0.1', () => done(x)); });
      await (await fetch(`http://127.0.0.1:${(srv.address() as { port: number }).port}/data/rules.json`)).text();
      await new Promise((done) => srv.close(done));
      return readFile(file, 'utf8');
    };
    const first = await readFile(file, 'utf8');
    expect(await restart()).toBe(first);
    const config = JSON.parse(await readFile(join(s.dir, 'config.json'), 'utf8')) as { rules: Record<string, { title: string }> };
    config.rules.rule1!.title = 'Changed';
    await writeFile(join(s.dir, 'config.json'), JSON.stringify(config));
    const changed = JSON.parse(await restart()) as { generatedAt: string; rules: Record<string, { title: string }> };
    expect([changed.rules.rule1!.title, changed.generatedAt]).toEqual(['Changed', '2030-01-01T00:00:00.000Z']);
  });
});

describe('variants.json at the start', () => {
  it('is only written if its content changes, so a start leaves no change in Git', async () => {
    const s = await start();
    await s.call('GET', '/data/variants.json'); // waits until the data folder is prepared
    const file = join(s.dir, 'data/variants.json');
    const restart = async (): Promise<string> => {
      const app = createApp({ configPath: join(s.dir, 'config.json'), reposPath: join(s.dir, 'repos.json'), dataDir: join(s.dir, 'data'), distDir: join(s.dir, 'nodist'), env: {}, now: () => new Date('2030-01-01T00:00:00Z') });
      const srv = await new Promise<Server>((done) => { const x = app.listen(0, '127.0.0.1', () => done(x)); });
      await (await fetch(`http://127.0.0.1:${(srv.address() as { port: number }).port}/data/variants.json`)).text();
      await new Promise((done) => srv.close(done));
      return readFile(file, 'utf8');
    };
    const first = await readFile(file, 'utf8');
    expect(await restart()).toBe(first);

    await mkdir(join(s.dir, 'variants'));
    await writeFile(join(s.dir, 'variants/strict.json'), JSON.stringify({ name: 'Strict' }));
    const changed = JSON.parse(await restart()) as VariantsData;
    expect(changed.variants.map((v) => v.id)).toEqual(['default', 'strict']);
    expect(changed.generatedAt).toBe('2030-01-01T00:00:00.000Z');

    await writeFile(file, '{damaged');
    expect((JSON.parse(await restart()) as VariantsData).variants).toHaveLength(2);
  });
});

describe('projects API', () => {
  it('adds a project (mock A3), writes repos.json and a not-evaluated stub, and lists it', async () => {
    const s = await start();
    const res = await s.call('POST', '/api/projects', { type: 'component', url: 'https://gitlab.com/inkscape/inkscape', description: 'Vector graphics' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 'gitlab.com__inkscape__inkscape', name: 'inkscape/inkscape', platform: 'gitlab', description: 'Vector graphics' });
    const repos = await s.readJson<{ repos: { name: string; platform?: string }[] }>('repos.json');
    expect(repos.repos.map((r) => r.name)).toEqual(['Existing', 'inkscape/inkscape']);
    const index = await s.readJson<IndexData>('data/index.json');
    expect(index.projects.find((p) => p.id === 'gitlab.com__inkscape__inkscape')).toMatchObject({ status: 'none', at: '' });
    expect((await s.call('GET', '/api/projects')).body.projects).toHaveLength(2);
    expect((await fetch(`${s.base}/data/index.json`)).headers.get('cache-control')).toBe('no-store');
  });
  it('requires a known project type, stores it and lets it be changed', async () => {
    const s = await start();
    const url = 'https://github.com/o/guide';
    for (const type of [undefined, '', 'other']) {
      const res = await s.call('POST', '/api/projects', { url, type });
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ error: 'invalid-type', message: expect.stringContaining('component, tooling or guidance') });
    }
    expect((await s.call('POST', '/api/projects', { url, type: 'guidance' })).body).toMatchObject({ type: 'guidance' });
    const id = 'github.com__o__guide';
    expect((await s.readJson<IndexData>('data/index.json')).projects.find((p) => p.id === id)).toMatchObject({ type: 'guidance' });
    expect((await s.call('PUT', `/api/projects/${id}`, { type: 'other' })).status).toBe(400);
    expect((await s.call('PUT', `/api/projects/${id}`, { name: 'Guide' })).body).toMatchObject({ type: 'guidance' });
    expect((await s.call('PUT', `/api/projects/${id}`, { type: 'component' })).body).toMatchObject({ type: 'component' });
    expect((await s.readJson<ProjectSummary>(`data/projects/${id}/index.json`)).type).toBe('component');
    expect((await s.readJson<{ repos: { type: string }[] }>('repos.json')).repos[1]).toMatchObject({ type: 'component' });
  });
  it('reports invalid, unsupported, incomplete and duplicate URLs with readable messages (mock A4)', async () => {
    const s = await start();
    expect((await s.call('POST', '/api/projects', { type: 'component', url: 'not a url' })).body).toMatchObject({ error: 'invalid' });
    expect((await s.call('POST', '/api/projects', { type: 'component', url: 'https://bitbucket.org/a/b' })).body).toMatchObject({ error: 'unsupported', message: expect.stringContaining('GitHub and GitLab') });
    expect((await s.call('POST', '/api/projects', { type: 'component', url: 'https://github.com/a' })).body).toMatchObject({ error: 'incomplete' });
    // The token is sent to the project host, so custom, look-alike and plain-HTTP hosts are refused by the API.
    for (const url of ['https://github.example.com/o/r', 'https://github.attacker.example/o/r', 'http://github.com/o/r', 'https://gitlab.corp.example/g/p']) {
      expect((await s.call('POST', '/api/projects', { type: 'component', url })).body, url).toMatchObject({ error: 'custom-host' });
    }
    const dup = await s.call('POST', '/api/projects', { type: 'component', url: 'https://github.com/o/existing' });
    expect(dup.status).toBe(409);
    expect(dup.body).toMatchObject({ error: 'duplicate', existing: 'Existing' });
  });
  it('edits name and description but not the URL, then deletes and unlinks from variants', async () => {
    const s = await start();
    const id = 'github.com__o__existing';
    expect((await s.call('PUT', `/api/projects/${id}`, { name: 'Renamed', description: 'New text' })).body).toMatchObject({ name: 'Renamed', description: 'New text' });
    expect((await s.call('PUT', `/api/projects/${id}`, { url: 'https://github.com/o/other' })).body).toMatchObject({ error: 'url-locked' });
    expect((await s.call('PUT', `/api/projects/${id}`, { url: 'https://github.com/o/existing' })).status).toBe(200);
    expect((await s.call('PUT', '/api/projects/github.com__o__ghost', { name: 'x' })).status).toBe(404);
    const v = await s.call('POST', '/api/variants', { name: 'Strict' });
    await s.call('POST', `/api/variants/${v.body.id}/projects`, { projectId: id });
    await s.waitJob((await s.call('POST', '/api/evaluate', { projectIds: [id] })).body.id);
    const del = await s.call('DELETE', `/api/projects/${id}`);
    expect(del.body).toEqual({ deleted: id, deletedRuns: 1 });
    expect((await s.readJson<IndexData>('data/index.json')).projects).toEqual([]);
    expect((await s.readJson<VariantsData>('data/variants.json')).variants[1]!.projects).toEqual([]);
    expect((await s.call('DELETE', `/api/projects/${id}`)).status).toBe(404);
  });
  it('recognizes the URL of a project in a GitLab sub group, whatever its case', async () => {
    const s = await start([{ name: 'Sub', type: 'component', platform: 'gitlab', owner: 'Group/Sub', repo: 'Repo' }]);
    const path = '/api/projects/gitlab.com__group__sub__repo';
    expect((await s.call('PUT', path, { url: 'https://gitlab.com/group/sub/repo', name: 'x' })).status).toBe(200);
    expect((await s.call('PUT', path, { url: 'https://gitlab.com/group/repo' })).body).toMatchObject({ error: 'url-locked' });
  });
  it('allows deleting the last project (empty state, mock A5)', async () => {
    const s = await start();
    expect((await s.call('DELETE', '/api/projects/github.com__o__existing')).status).toBe(200);
    expect((await s.call('GET', '/api/projects')).body.projects).toEqual([]);
  });
});

describe('adding a project that still has result files', () => {
  const ID = 'github.com__o__existing';
  const SUMMARY = `data/projects/${ID}/index.json`;
  /** Evaluates the project, then removes it from repos.json by hand; its result files stay. */
  const withLeftovers = async () => {
    const s = await start();
    const job = (await s.call('POST', '/api/evaluate', { projectIds: [ID] })).body;
    expect(await s.waitJob(String(job.id))).toMatchObject({ status: 'done' });
    await writeFile(join(s.dir, 'repos.json'), JSON.stringify({ repos: [] }));
    const { runs } = await s.readJson<ProjectSummary>(SUMMARY);
    expect(runs).toHaveLength(1);
    return { ...s, runs };
  };
  const project = { url: 'https://github.com/o/existing', type: 'component' };

  it.each([
    ['POST /api/projects', '/api/projects', { ...project, name: 'Again' }, 201, 'Again'],
    ['POST /api/import', '/api/import', { projects: [project] }, 200, 'o/existing'],
  ])('keeps the runs with %s', async (_title, path, body, status, name) => {
    const s = await withLeftovers();
    expect((await s.call('POST', path, body)).status).toBe(status);
    expect(await s.readJson<ProjectSummary>(SUMMARY)).toMatchObject({ name, runs: s.runs });
    expect((await s.readJson<IndexData>('data/index.json')).projects).toMatchObject([{ id: ID, name, status: s.runs[0]!.status, at: s.runs[0]!.at }]);
  });
  it.each([
    ['POST /api/projects', '/api/projects', project],
    ['POST /api/import', '/api/import', { projects: [project] }],
  ])('changes nothing if the old summary is damaged, with %s', async (_title, path, body) => {
    const s = await withLeftovers();
    await writeFile(join(s.dir, SUMMARY), '{broken');
    expect((await s.call('POST', path, body))).toMatchObject({ status: 500, body: { error: 'invalid-data' } });
    expect(await s.readJson('repos.json')).toEqual({ repos: [] });
    expect(await readFile(join(s.dir, SUMMARY), 'utf8')).toBe('{broken');
  });
  it('starts without runs if the project was deleted in the app', async () => {
    const s = await start();
    const job = (await s.call('POST', '/api/evaluate', { projectIds: [ID] })).body;
    await s.waitJob(String(job.id));
    expect((await s.call('DELETE', `/api/projects/${ID}`)).status).toBe(200);
    expect((await s.call('POST', '/api/projects', project)).status).toBe(201);
    expect((await s.readJson<ProjectSummary>(SUMMARY)).runs).toEqual([]);
  });
});

describe('runs API', () => {
  const id = 'github.com__o__existing';
  it('deletes a single run, keeps the others and updates the index', async () => {
    const s = await start();
    await s.waitJob((await s.call('POST', '/api/evaluate', { projectIds: [id] })).body.id);
    await new Promise((r) => setTimeout(r, 1100)); // run ids have second resolution
    await s.waitJob((await s.call('POST', '/api/evaluate', { projectIds: [id] })).body.id);
    const runs = (await readProjectFull(join(s.dir, 'data'), id)).runs;
    expect(runs).toHaveLength(2);
    const del = await s.call('DELETE', `/api/projects/${id}/runs/${runs[0]!.id}`);
    expect(del.body).toEqual({ deleted: runs[0]!.id });
    const after = await readProjectFull(join(s.dir, 'data'), id);
    expect(after.runs.map((r) => r.id)).toEqual([runs[1]!.id]);
    expect((await s.readJson<IndexData>('data/index.json')).projects[0]!.at).toBe(runs[1]!.at);
    expect((await fetch(`${s.base}/data/projects/${id}/runs/${runs[0]!.id}.json`)).status).toBe(404);
    expect((await s.call('DELETE', `/api/projects/${id}/runs/${runs[0]!.id}`)).status).toBe(404);
  });
  it('rejects bad run and project ids', async () => {
    const s = await start();
    expect((await s.call('DELETE', `/api/projects/${id}/runs/..%2F..%2Fconfig`)).status).toBe(400);
    expect((await s.call('DELETE', `/api/projects/${id}/runs/not-a-run`)).status).toBe(400);
    expect((await s.call('DELETE', '/api/projects/..%2Fx/runs/20260101T000000Z-default')).status).toBe(400);
  });
  it('removes the whole project folder when the project is deleted', async () => {
    const s = await start();
    await s.waitJob((await s.call('POST', '/api/evaluate', { projectIds: [id] })).body.id);
    await s.call('DELETE', `/api/projects/${id}`);
    expect((await fetch(`${s.base}/data/projects/${id}/index.json`)).status).toBe(404);
  });
});

describe('notes API', () => {
  const id = 'github.com__o__existing';
  it('saves notes as a Markdown file, serves them under /data, and removes them when emptied', async () => {
    const s = await start();
    expect((await fetch(`${s.base}/data/notes/${id}.md`)).status).toBe(404);
    const saved = await s.call('PUT', `/api/projects/${id}/notes`, { markdown: '# Hello\n\n- a\n- b' });
    expect(saved.body).toEqual({ saved: true, length: 16 });
    expect(await readFile(join(s.dir, 'data', 'notes', `${id}.md`), 'utf8')).toBe('# Hello\n\n- a\n- b\n');
    expect(await (await fetch(`${s.base}/data/notes/${id}.md`)).text()).toContain('# Hello');
    await s.call('PUT', `/api/projects/${id}/notes`, { markdown: '   ' });
    expect((await fetch(`${s.base}/data/notes/${id}.md`)).status).toBe(404);
  });
  it('rejects invalid notes, unknown projects and bad ids', async () => {
    const s = await start();
    expect((await s.call('PUT', `/api/projects/${id}/notes`, { markdown: 42 })).body).toMatchObject({ error: 'invalid-notes' });
    expect((await s.call('PUT', `/api/projects/${id}/notes`, {})).status).toBe(400);
    expect((await s.call('PUT', `/api/projects/${id}/notes`, { markdown: 'x'.repeat(100_001) })).status).toBe(400);
    expect((await s.call('PUT', '/api/projects/github.com__o__ghost/notes', { markdown: 'x' })).status).toBe(404);
    expect((await s.call('PUT', '/api/projects/..%2Fx/notes', { markdown: 'x' })).status).toBe(400);
  });
  it.each([['three bytes each', '\u5b57'], ['escaped in JSON', '\u0001']])('saves notes of the maximum length with characters that need more space: %s', async (_title, character) => {
    const s = await start();
    const markdown = character.repeat(100_000);
    expect(await s.call('PUT', `/api/projects/${id}/notes`, { markdown })).toMatchObject({ status: 200, body: { saved: true, length: 100_000 } });
    expect(await readFile(join(s.dir, 'data', 'notes', `${id}.md`), 'utf8')).toBe(`${markdown}\n`);
  });
  it('deletes the notes together with the project', async () => {
    const s = await start();
    await s.call('PUT', `/api/projects/${id}/notes`, { markdown: 'keep me' });
    await s.call('DELETE', `/api/projects/${id}`);
    expect((await fetch(`${s.base}/data/notes/${id}.md`)).status).toBe(404);
  });
});

describe('variants API', () => {
  it('removes the description of a variant if it is sent empty, and keeps it if it is not sent', async () => {
    const s = await start();
    await s.call('POST', '/api/variants', { name: 'Strict', description: 'old' });
    expect((await s.call('PUT', '/api/variants/strict', { name: 'Strict' })).body).toMatchObject({ description: 'old' });
    expect((await s.call('PUT', '/api/variants/strict', { name: 'Strict', description: '' })).body).not.toHaveProperty('description');
    expect(await s.readJson('variants/strict.json')).not.toHaveProperty('description');
  });
  it('creates, updates, links, unlinks and deletes variants and refreshes variants.json', async () => {
    const s = await start();
    const created = await s.call('POST', '/api/variants', { name: 'Productive Use (Strict)', description: 'd', infoTolerance: 1, rules: { rule8: { enabled: false } } });
    expect(created.status).toBe(201);
    expect(created.body.id).toBe('productive-use-strict');
    const second = await s.call('POST', '/api/variants', { name: 'Productive Use (Strict)' });
    expect(second.body.id).toBe('productive-use-strict-2');
    expect((await s.call('PUT', '/api/variants/productive-use-strict', { infoTolerance: 3, name: 'Renamed' })).body).toMatchObject({ name: 'Renamed', infoTolerance: 3, optionalTolerance: 0, description: 'd', rules: { rule8: { enabled: false } } });
    expect((await s.call('PUT', '/api/variants/productive-use-strict', { optionalTolerance: 2 })).body).toMatchObject({ name: 'Renamed', infoTolerance: 3, optionalTolerance: 2 });
    expect((await s.call('POST', '/api/variants/productive-use-strict/projects', { projectId: 'github.com__o__existing' })).body.projects).toEqual(['github.com__o__existing']);
    expect((await s.call('POST', '/api/variants/productive-use-strict/projects', { projectId: 'github.com__o__ghost' })).status).toBe(404);
    expect((await s.readJson<VariantsData>('data/variants.json')).variants.map((v) => v.id)).toEqual(['default', 'productive-use-strict', 'productive-use-strict-2']);
    // The same JSON format as the command line writes, so a server start does not reformat the committed file.
    const text = await readFile(join(s.dir, 'data/variants.json'), 'utf8');
    expect(text).toBe(`${formatJson(JSON.parse(text))}\n`);
    expect((await s.call('DELETE', '/api/variants/productive-use-strict/projects/github.com__o__existing')).body.projects).toEqual([]);
    expect((await s.call('GET', '/api/variants')).body.variants).toHaveLength(2);
    expect((await s.call('DELETE', '/api/variants/productive-use-strict-2')).status).toBe(200);
    expect((await s.call('DELETE', '/api/variants/productive-use-strict-2')).status).toBe(404);
  });
  it('changes, links and deletes a variant stored as YAML', async () => {
    const s = await start();
    const ID = 'github.com__o__existing';
    await mkdir(join(s.dir, 'variants'));
    for (const id of ['edited', 'linked', 'removed']) await writeFile(join(s.dir, `variants/${id}.yaml`), `name: ${id}\nrules: {}\nprojects: [${id === 'linked' ? ID : ''}]\n`);
    const variants = async () => (await s.call('GET', '/api/variants')).body.variants as { id: string; name: string; projects: string[] }[];
    expect((await s.call('PUT', '/api/variants/edited', { name: 'Renamed' })).status).toBe(200);
    expect((await s.call('POST', '/api/variants/edited/projects', { projectId: ID })).status).toBe(200);
    expect((await s.call('DELETE', '/api/variants/removed')).status).toBe(200);
    expect(await variants()).toMatchObject([{ id: 'edited', name: 'Renamed', projects: [ID] }, { id: 'linked', projects: [ID] }]);
    // Deleting the project removes it from both variants.
    expect((await s.call('DELETE', `/api/projects/${ID}`)).status).toBe(200);
    expect(await variants()).toMatchObject([{ id: 'edited', projects: [] }, { id: 'linked', projects: [] }]);
    expect((await readdir(join(s.dir, 'variants'))).sort()).toEqual(['edited.json', 'linked.json']);
  });
  it('gives variants with a reserved name another id', async () => {
    const s = await start();
    const created = [];
    for (const name of ['All', 'Adhoc', 'New', 'All']) created.push((await s.call('POST', '/api/variants', { name })).body);
    expect(created).toMatchObject([{ id: 'all-2', name: 'All' }, { id: 'adhoc-2' }, { id: 'new-2' }, { id: 'all-3', name: 'All' }]);
  });
  it('rejects invalid variants', async () => {
    const s = await start();
    expect((await s.call('POST', '/api/variants', { name: '' })).body).toMatchObject({ error: 'invalid-variant' });
    expect((await s.call('POST', '/api/variants', { name: '###' })).body).toMatchObject({ error: 'invalid-variant' });
    expect((await s.call('POST', '/api/variants', { name: 'x', rules: { nope: { enabled: false } } })).body).toMatchObject({ error: 'invalid-variant', message: expect.stringContaining('unknown rule') });
    expect((await s.call('POST', '/api/variants', { name: 'x', infoTolerance: 99 })).status).toBe(400);
    expect((await s.call('POST', '/api/variants', { name: 'x', optionalTolerance: 99 })).status).toBe(400);
    expect((await s.call('POST', '/api/variants', { name: 'x', rules: { rule1: { config: { min: 'many' } } } })).body).toMatchObject({ error: 'invalid-variant', message: expect.stringContaining('rule1/config/min') });
    expect((await s.call('PUT', '/api/variants/ghost', { name: 'x' })).status).toBe(404);
    expect((await s.call('POST', '/api/variants/ghost/projects', { projectId: 'github.com__o__existing' })).status).toBe(404);
  });
});

describe('tags API (ADR-008)', () => {
  const a = 'github.com__o__a';
  const b = 'github.com__o__b';
  const repos = [
    { name: 'A', type: 'component', owner: 'o', repo: 'a', tags: ['Alpha'] },
    { name: 'B', type: 'tooling', owner: 'o', repo: 'b' },
  ];
  const tagsInIndex = async (s: Awaited<ReturnType<typeof start>>) =>
    Object.fromEntries((await s.readJson<IndexData>('data/index.json')).projects.map((p) => [p.id, p.tags]));
  /** index.json lists only projects with result files, so the tests evaluate the start projects first. */
  const startEvaluated = async () => {
    const s = await start(repos);
    await s.waitJob((await s.call('POST', '/api/evaluate', {})).body.id);
    return s;
  };

  it('stores tags of a new project in the existing spelling and copies them to index.json', async () => {
    const s = await start(repos);
    const res = await s.call('POST', '/api/projects', { type: 'component', url: 'https://github.com/o/c', tags: [' alpha ', 'Team  Blue', 'ALPHA'] });
    expect(res.status).toBe(201);
    expect(res.body.tags).toEqual(['Alpha', 'Team Blue']);
    expect((await tagsInIndex(s))['github.com__o__c']).toEqual(['Alpha', 'Team Blue']);
  });

  it('sets and clears the tags of a project with PUT and keeps them when tags are not sent', async () => {
    const s = await startEvaluated();
    expect((await s.call('PUT', `/api/projects/${b}`, { tags: ['alpha', 'Beta'] })).body.tags).toEqual(['Alpha', 'Beta']);
    expect((await s.call('PUT', `/api/projects/${b}`, { name: 'B2' })).body.tags).toEqual(['Alpha', 'Beta']);
    const cleared = await s.call('PUT', `/api/projects/${a}`, { tags: [] });
    expect(cleared.body.tags).toBeUndefined();
    const file = await s.readJson<{ repos: { name: string; tags?: string[] }[] }>('repos.json');
    expect(file.repos.map((r) => r.tags)).toEqual([undefined, ['Alpha', 'Beta']]);
    expect(await tagsInIndex(s)).toEqual({ [a]: undefined, [b]: ['Alpha', 'Beta'] });
  });

  it('rejects invalid tag lists', async () => {
    const s = await start(repos);
    for (const tags of ['Alpha', ['a/b'], [42], ['-x'], ['x'.repeat(41)], Array.from({ length: 11 }, (_, i) => `t${i}`)]) {
      expect((await s.call('PUT', `/api/projects/${a}`, { tags })).body.error, JSON.stringify(tags)).toBe('invalid-tags');
    }
  });

  it('adds a tag to several projects, removes it from one, then deletes it everywhere', async () => {
    const s = await startEvaluated();
    const added = await s.call('POST', '/api/tags/alpha/projects', { projectIds: [a, b] });
    expect(added.body).toEqual({ tag: 'Alpha', projects: [a, b] });
    expect(await tagsInIndex(s)).toEqual({ [a]: ['Alpha'], [b]: ['Alpha'] });
    const removed = await s.call('DELETE', `/api/tags/Alpha/projects/${a}`);
    expect(removed.body).toEqual({ tag: 'Alpha', projects: [b] });
    expect((await s.call('DELETE', `/api/tags/Alpha/projects/${a}`)).status).toBe(404);
    expect((await s.call('DELETE', '/api/tags/alpha')).body).toEqual({ deleted: 'alpha', projects: 1 });
    expect(await tagsInIndex(s)).toEqual({ [a]: undefined, [b]: undefined });
    expect((await s.call('DELETE', '/api/tags/Alpha')).status).toBe(404);
  });

  it('rejects bad tags, bad or unknown project ids and projects with too many tags', async () => {
    const s = await start([...repos, { name: 'Full', type: 'component', owner: 'o', repo: 'full', tags: Array.from({ length: 10 }, (_, i) => `t${i}`) }]);
    expect((await s.call('POST', '/api/tags/%2Dbad/projects', { projectIds: [a] })).body.error).toBe('bad-tag');
    expect((await s.call('POST', '/api/tags/Alpha/projects', { projectIds: [] })).body.error).toBe('bad-id');
    expect((await s.call('POST', '/api/tags/Alpha/projects', { projectIds: ['../x'] })).body.error).toBe('bad-id');
    expect((await s.call('POST', '/api/tags/Alpha/projects', { projectIds: ['github.com__o__nope'] })).status).toBe(404);
    expect((await s.call('POST', '/api/tags/New/projects', { projectIds: ['github.com__o__full'] })).body.error).toBe('too-many-tags');
    expect((await s.call('POST', '/api/tags/t1/projects', { projectIds: ['github.com__o__full'] })).status).toBe(200);
  });

  it('keeps the tags in index.json after an evaluation', async () => {
    const s = await startEvaluated();
    expect((await tagsInIndex(s))[a]).toEqual(['Alpha']);
  });
});

describe('package.json import API (ADR-007)', () => {
  const docs: Record<string, unknown> = {
    '@ui5/webcomponents': { repository: 'git+https://github.com/UI5/webcomponents.git' },
    '@ui5/webcomponents-fiori': { repository: { url: 'https://github.com/UI5/webcomponents' } },
    vitest: { repository: 'github:vitest-dev/vitest' },
    existing: { repository: 'https://github.com/o/existing' },
  };
  const registry = (async (url: string) => {
    const name = decodeURIComponent(url.replace('https://registry.npmjs.org/', '').replace(/\/latest$/, ''));
    return name in docs ? Response.json(docs[name]) : new Response('', { status: 404 });
  }) as typeof fetch;
  const dep = (name: string, kind = 'dependencies', spec = '^1') => ({ name, spec, kind });

  it('resolves dependencies to projects, groups a monorepo, marks existing projects and lists the rest', async () => {
    const s = await start(undefined, undefined, registry);
    const res = await s.call('POST', '/api/import/resolve', { dependencies: [dep('@ui5/webcomponents-fiori'), dep('@ui5/webcomponents'), dep('vitest', 'devDependencies'), dep('existing'), dep('gone'), dep('lib', 'dependencies', 'file:../lib')] });
    expect(res.status).toBe(200);
    expect(res.body.projects.map((p: { id: string; npmPackage: string; existing?: string; packages: unknown[] }) => [p.id, p.npmPackage, p.existing, p.packages.length])).toEqual([
      ['github.com__o__existing', 'existing', 'Existing', 1],
      ['github.com__ui5__webcomponents', '@ui5/webcomponents', undefined, 2],
      ['github.com__vitest-dev__vitest', 'vitest', undefined, 1],
    ]);
    expect(res.body.unresolved.map((u: { name: string; reason: string }) => [u.name, u.reason])).toEqual([['gone', 'not-found'], ['lib', 'local']]);
    expect((await s.call('POST', '/api/import/resolve', { dependencies: [] })).body.error).toBe('invalid-dependencies');
  });

  it('adds new projects with type, npm package and tags, tags existing ones, and rebuilds the index once', async () => {
    const s = await start([{ name: 'Existing', type: 'component', owner: 'o', repo: 'existing', tags: ['Old'] }], undefined, registry);
    const res = await s.call('POST', '/api/import', {
      projects: [
        { url: 'https://github.com/UI5/webcomponents', type: 'component', npmPackage: '@ui5/webcomponents' },
        { url: 'https://github.com/vitest-dev/vitest', type: 'tooling', npmPackage: 'Bad Name' },
        { url: 'https://github.com/o/existing', type: 'component' },
        { url: 'https://github.com/UI5/webcomponents', type: 'component' },
        { url: 'https://github.example.com/o/r', type: 'component' },
        { url: 'https://github.com/a/b', type: 'unknown' },
        { url: 'https://github.com/bad_owner/r', type: 'component' },
      ],
      tags: ['sap-app', 'old'],
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      added: ['github.com__ui5__webcomponents', 'github.com__vitest-dev__vitest'],
      tagged: ['github.com__o__existing'],
      skipped: [{ url: 'https://github.example.com/o/r', reason: 'invalid-url' }, { url: 'https://github.com/a/b', reason: 'invalid-type' }, { url: 'https://github.com/bad_owner/r', reason: 'invalid' }],
      tags: ['sap-app', 'Old'],
    });
    const repos = (await s.readJson<{ repos: { name: string; type: string; npmPackage?: string; tags?: string[] }[] }>('repos.json')).repos;
    expect(repos).toEqual([
      { name: 'Existing', type: 'component', owner: 'o', repo: 'existing', tags: ['Old', 'sap-app'] },
      { name: 'UI5/webcomponents', type: 'component', owner: 'UI5', repo: 'webcomponents', npmPackage: '@ui5/webcomponents', tags: ['sap-app', 'Old'] },
      { name: 'vitest-dev/vitest', type: 'tooling', owner: 'vitest-dev', repo: 'vitest', tags: ['sap-app', 'Old'] },
    ]);
    const index = await s.readJson<IndexData>('data/index.json');
    expect(index.projects.map((p) => [p.id, p.status, p.tags])).toEqual([
      ['github.com__o__existing', 'none', ['Old', 'sap-app']],
      ['github.com__ui5__webcomponents', 'none', ['sap-app', 'Old']],
      ['github.com__vitest-dev__vitest', 'none', ['sap-app', 'Old']],
    ]);
  });

  it('imports without tags, skips projects with too many tags and rejects bad requests', async () => {
    const full = Array.from({ length: 10 }, (_, i) => `t${i}`);
    const s = await start([{ name: 'Full', type: 'component', owner: 'o', repo: 'full', tags: full }]);
    const res = await s.call('POST', '/api/import', { projects: [{ url: 'https://github.com/o/full', type: 'component' }, { url: 'https://gitlab.com/g/r', type: 'tooling' }], tags: ['New'] });
    expect(res.body.skipped).toEqual([{ url: 'https://github.com/o/full', reason: 'too-many-tags' }]);
    expect((await s.call('POST', '/api/import', { projects: [{ url: 'https://github.com/o/plain', type: 'tooling' }] })).body.added).toEqual(['github.com__o__plain']);
    const repos = (await s.readJson<{ repos: { repo: string; platform?: string; tags?: string[] }[] }>('repos.json')).repos;
    expect(repos.map((r) => [r.repo, r.platform, r.tags?.length])).toEqual([['full', undefined, 10], ['r', 'gitlab', 1], ['plain', undefined, undefined]]);
    expect((await s.call('POST', '/api/import', { projects: [] })).body.error).toBe('invalid-import');
    expect((await s.call('POST', '/api/import', { projects: [{ url: 'https://github.com/o/x', type: 'tooling' }], tags: ['a/b'] })).body.error).toBe('invalid-tags');
    const before = await readFile(join(s.dir, 'repos.json'), 'utf8');
    expect((await s.call('POST', '/api/import', { projects: [{ url: 'nope', type: 'tooling' }] })).body).toMatchObject({ added: [], skipped: [{ reason: 'invalid-url' }] });
    expect(await readFile(join(s.dir, 'repos.json'), 'utf8')).toBe(before);
  });
});

describe('evaluate API', () => {
  it('runs a job with progress and a status summary, then exposes results via /data', async () => {
    const s = await start([{ name: 'A', type: 'component', owner: 'o', repo: 'a' }, { name: 'B', type: 'component', owner: 'o', repo: 'b' }]);
    const start1 = await s.call('POST', '/api/evaluate', {});
    expect(start1.status).toBe(202);
    const job = await s.waitJob(start1.body.id);
    expect(job).toMatchObject({ status: 'done', label: 'All Checks (Defaults)', projectIds: ['github.com__o__a', 'github.com__o__b'] });
    expect(Object.values(job.summary as Record<string, number>).reduce((a, b) => a + b, 0)).toBe(2);
    expect((await s.call('GET', '/api/jobs/current')).body.job.id).toBe(job.id);
    const project = (await (await fetch(`${s.base}/data/projects/github.com__o__a/index.json`)).json()) as ProjectSummary;
    expect(project.runs).toHaveLength(1);
  });
  it('runs a variant and an ad hoc selection', async () => {
    const s = await start();
    const v = await s.call('POST', '/api/variants', { name: 'Strict', projects: ['github.com__o__existing'] });
    const run = await s.waitJob((await s.call('POST', '/api/evaluate', { variantId: v.body.id })).body.id);
    expect(run.status).toBe('done');
    expect(run.label).toBe('Strict');
    const adHoc = await s.waitJob((await s.call('POST', '/api/evaluate', { projectIds: ['github.com__o__existing'], adHoc: { infoTolerance: 2, rules: { rule1: { enabled: false } } } })).body.id);
    expect(adHoc.label).toBe('Ad Hoc Selection');
    const data = await readProjectFull(join(s.dir, 'data'), 'github.com__o__existing');
    expect(data.history.map((h) => h.variantId)).toEqual(['adhoc', 'strict']);
    expect((await s.call('POST', '/api/evaluate', { adHoc: { infoTolerance: 'x', rules: {} } })).body).toMatchObject({ error: 'invalid-adhoc' });
    expect((await s.call('POST', '/api/evaluate', { adHoc: { infoTolerance: 0, optionalTolerance: 'x', rules: {} } })).body).toMatchObject({ error: 'invalid-adhoc' });
    expect((await readProjectFull(join(s.dir, 'data'), 'github.com__o__existing')).history[0]).toMatchObject({ infoTolerance: 2, optionalTolerance: 0 });
    const wrong = await s.call('POST', '/api/evaluate', { projectIds: ['github.com__o__existing'], adHoc: { infoTolerance: 0, rules: { rule1: { config: { min: 'many' } } } } });
    expect(wrong.status).toBe(400);
    expect(wrong.body).toMatchObject({ error: 'invalid-adhoc', message: expect.stringContaining('rule1/config/min') });
  });
  it('relabels an ad hoc run when its settings are saved as a variant (mock E4)', async () => {
    const s = await start();
    const id = 'github.com__o__existing';
    await s.waitJob((await s.call('POST', '/api/evaluate', { projectIds: [id], adHoc: { infoTolerance: 1, rules: { rule1: { enabled: false } } } })).body.id);
    const run = (await readProjectFull(join(s.dir, 'data'), id)).history[0]!;
    expect(run).toMatchObject({ variantId: 'adhoc', settings: { rule1: { enabled: false } } });
    const created = await s.call('POST', '/api/variants', { name: 'From Run', infoTolerance: 1, rules: run.settings, projects: [id], relabelRun: { projectId: id, at: run.at } });
    expect(created.status).toBe(201);
    const after = (await readProjectFull(join(s.dir, 'data'), id)).history[0]!;
    expect(after).toMatchObject({ variantId: 'from-run', variantName: 'From Run' });
    expect(after.settings).toBeUndefined();
    expect((await s.call('POST', '/api/variants', { name: 'Bad', relabelRun: { projectId: '../x', at: 'x' } })).status).toBe(400);
    expect((await s.call('GET', '/api/variants')).body.variants.map((v: { id: string }) => v.id)).toEqual(['from-run']); // nothing was saved for the bad request
  });
  it('rejects project ids that are not a list instead of evaluating every project', async () => {
    const s = await start();
    for (const projectIds of ['github.com__o__existing', null, { 0: 'github.com__o__existing' }]) {
      expect(await s.call('POST', '/api/evaluate', { projectIds }), JSON.stringify(projectIds)).toMatchObject({ status: 400, body: { error: 'bad-id' } });
    }
    expect((await s.call('GET', '/api/jobs/current')).body).toEqual({ job: null });
  });
  it('reports failures, rejects a second job while one runs, and 404 for unknown jobs', async () => {
    const s = await start();
    const failed = await s.waitJob((await s.call('POST', '/api/evaluate', { variantId: 'ghost' })).body.id);
    expect(failed).toMatchObject({ status: 'failed', error: expect.stringContaining('Unknown variant') });
    const a = await s.call('POST', '/api/evaluate', {});
    const b = await s.call('POST', '/api/evaluate', {});
    expect([a.status, b.status]).toContain(202);
    if (b.status === 409) expect(b.body).toMatchObject({ error: 'busy' });
    await s.waitJob(a.body.id);
    expect((await s.call('GET', '/api/jobs/unknown')).status).toBe(404);
  });
});

describe('writes during an evaluation (ADR-016)', () => {
  const id = 'github.com__o__existing';

  it('rejects changes to projects, runs and variants with 409 and keeps the files', async () => {
    let release!: () => void;
    const s = await start(undefined, new Promise<void>((r) => (release = r)));
    await s.call('POST', '/api/variants', { name: 'Strict' });
    const job = await s.call('POST', '/api/evaluate', {});
    expect(job.status).toBe(202);
    const before = await readFile(join(s.dir, 'repos.json'), 'utf8');
    const changes: [string, string, unknown?][] = [
      ['POST', '/api/projects', { type: 'component', url: 'https://github.com/o/new' }],
      ['PUT', `/api/projects/${id}`, { name: 'Renamed' }],
      ['DELETE', `/api/projects/${id}`],
      ['DELETE', `/api/projects/${id}/runs/20260101T000000Z-default`],
      ['POST', '/api/variants', { name: 'New' }],
      ['PUT', '/api/variants/strict', { name: 'Renamed' }],
      ['DELETE', '/api/variants/strict'],
      ['POST', '/api/variants/strict/projects', { projectId: id }],
      ['DELETE', `/api/variants/strict/projects/${id}`],
      ['POST', '/api/tags/Alpha/projects', { projectIds: [id] }],
      ['DELETE', `/api/tags/Alpha/projects/${id}`],
      ['DELETE', '/api/tags/Alpha'],
      ['POST', '/api/import', { projects: [{ url: 'https://github.com/o/new', type: 'component' }] }],
    ];
    for (const [method, path, body] of changes) {
      const res = await s.call(method, path, body);
      expect([res.status, res.body.error], `${method} ${path}`).toEqual([409, 'busy']);
    }
    expect(await readFile(join(s.dir, 'repos.json'), 'utf8')).toBe(before);
    expect((await s.call('PUT', `/api/projects/${id}/notes`, { markdown: 'still editable' })).status).toBe(200);
    release();
    expect(await s.waitJob(job.body.id)).toMatchObject({ status: 'done' });
    expect((await s.call('DELETE', `/api/projects/${id}`)).status).toBe(200);
    expect((await s.readJson<IndexData>('data/index.json')).projects).toEqual([]);
  });

  it('runs parallel writes one after the other, so none is lost', async () => {
    const s = await start();
    const names = ['p1', 'p2', 'p3', 'p4', 'p5'];
    const results = await Promise.all(names.map((n) => s.call('POST', '/api/projects', { type: 'component', url: `https://github.com/o/${n}` })));
    expect(results.map((r) => r.status)).toEqual(names.map(() => 201));
    expect((await s.readJson<{ repos: unknown[] }>('repos.json')).repos).toHaveLength(6);
    expect((await s.readJson<IndexData>('data/index.json')).projects.map((p) => p.name).sort()).toEqual(['Existing', ...names.map((n) => `o/${n}`)]);
    expect((await readdir(s.dir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('names a damaged result file and still lets its project be deleted', async () => {
    const s = await start();
    await mkdir(join(s.dir, 'data/projects', id), { recursive: true });
    await writeFile(join(s.dir, 'data/projects', id, 'index.json'), '{broken');
    const edit = await s.call('PUT', `/api/projects/${id}`, { name: 'x' });
    expect(edit.status).toBe(500);
    expect(edit.body).toMatchObject({ error: 'invalid-data', message: expect.stringContaining('Damaged result file') });
    expect((await s.call('DELETE', `/api/projects/${id}`)).body).toEqual({ deleted: id, deletedRuns: 0 });
  });
  it('changes nothing if the result file of another project is damaged', async () => {
    const other = { name: 'Other', type: 'component', owner: 'o', repo: 'other', tags: ['Old'] };
    const s = await start([{ name: 'Existing', type: 'component', owner: 'o', repo: 'existing' }, other]);
    const otherId = 'github.com__o__other';
    await s.waitJob((await s.call('POST', '/api/evaluate', { projectIds: [otherId], adHoc: { rules: {}, infoTolerance: 0 } })).body.id);
    const run = (await s.readJson<ProjectSummary>(`data/projects/${otherId}/index.json`)).runs[0]!;
    await writeFile(join(s.dir, 'data/projects', id, 'index.json'), '{broken');
    const files = async () => Promise.all(['repos.json', 'data/index.json', `data/projects/${otherId}/index.json`].map((f) => readFile(join(s.dir, f), 'utf8')));
    const before = await files();
    const project = { url: 'https://github.com/o/new', type: 'component' };
    const requests: [string, string, unknown?][] = [
      ['POST', '/api/projects', project],
      ['POST', '/api/import', { projects: [project] }],
      ['PUT', `/api/projects/${otherId}`, { name: 'x' }],
      ['DELETE', `/api/projects/${otherId}/runs/${run.id}`],
      ['DELETE', `/api/projects/${otherId}`],
      ['POST', '/api/tags/New/projects', { projectIds: [otherId] }],
      ['DELETE', `/api/tags/Old/projects/${otherId}`],
      ['DELETE', '/api/tags/Old'],
      ['POST', '/api/variants', { name: 'Saved', relabelRun: { projectId: otherId, at: run.at } }],
    ];
    for (const [method, path, body] of requests) {
      expect(await s.call(method, path, body), `${method} ${path}`).toMatchObject({ status: 500, body: { error: 'invalid-data' } });
      expect(await files(), `${method} ${path}`).toEqual(before);
    }
    expect((await s.call('GET', '/api/variants')).body.variants).toEqual([]);
    // Without the damaged project the same change works.
    expect((await s.call('DELETE', `/api/projects/${id}`)).status).toBe(200);
    expect((await s.call('POST', '/api/projects', project)).status).toBe(201);
  });
});
