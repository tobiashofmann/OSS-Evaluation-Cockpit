// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, detectCapabilities, request, setErrorTranslation } from '../src/ui/api';

const json = (body: unknown, status = 200, type = 'application/json') => new Response(JSON.stringify(body), { status, headers: { 'content-type': type } });

describe('detectCapabilities', () => {
  it('is the server flavor only when the API answers JSON with write access', async () => {
    expect(await detectCapabilities((async () => json({ write: true, flavor: 'server' })) as unknown as typeof fetch)).toEqual({ write: true, flavor: 'server' });
  });
  it('is read-only for 404, an HTML fallback page, write=false and network errors', async () => {
    const f = (r: () => Promise<Response>) => r as unknown as typeof fetch;
    expect((await detectCapabilities(f(async () => new Response('nf', { status: 404 })))).write).toBe(false);
    expect((await detectCapabilities(f(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })))).write).toBe(false);
    expect((await detectCapabilities(f(async () => json({ write: false })))).write).toBe(false);
    expect(await detectCapabilities(f(async () => { throw new Error('offline'); }))).toEqual({ write: false, flavor: 'static' });
  });
});

describe('request', () => {
  it('sends JSON and returns the parsed body', async () => {
    const f = vi.fn(async () => json({ ok: 1 }));
    expect(await request('POST', '/projects', { url: 'x' }, f as unknown as typeof fetch)).toEqual({ ok: 1 });
    expect(f).toHaveBeenCalledWith('./api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"url":"x"}' });
  });
  it('throws ApiError with the server message and extra fields', async () => {
    const f = (async () => json({ error: 'duplicate', message: 'Already there', existing: 'Foo' }, 409)) as unknown as typeof fetch;
    await expect(request('POST', '/projects', {}, f)).rejects.toMatchObject({ status: 409, code: 'duplicate', message: 'Already there', extra: { existing: 'Foo' } });
    await expect(request('GET', '/x', undefined, (async () => new Response('boom', { status: 500 })) as unknown as typeof fetch)).rejects.toBeInstanceOf(ApiError);
    expect(await request('DELETE', '/x', undefined, (async () => new Response('', { status: 200 })) as unknown as typeof fetch)).toEqual({});
  });
});

describe('api wrappers', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Every wrapper with the request it must send: [name, call, method, path, body]. */
  const cases: [keyof typeof api, () => Promise<unknown>, string, string, unknown?][] = [
    ['projects', () => api.projects(), 'GET', '/projects'],
    ['addProject', () => api.addProject({ url: 'u', type: 'tooling' }), 'POST', '/projects', { url: 'u', type: 'tooling' }],
    ['updateProject', () => api.updateProject('p', { name: 'n' }), 'PUT', '/projects/p', { name: 'n' }],
    ['deleteRun', () => api.deleteRun('p', 'r'), 'DELETE', '/projects/p/runs/r'],
    ['saveNotes', () => api.saveNotes('p', '# note'), 'PUT', '/projects/p/notes', { markdown: '# note' }],
    ['deleteProject', () => api.deleteProject('p'), 'DELETE', '/projects/p'],
    ['tagProjects', () => api.tagProjects('Portal Relaunch', ['p']), 'POST', '/tags/Portal%20Relaunch/projects', { projectIds: ['p'] }],
    ['untagProject', () => api.untagProject('R&D', 'p'), 'DELETE', '/tags/R%26D/projects/p'],
    ['deleteTag', () => api.deleteTag('Ops'), 'DELETE', '/tags/Ops'],
    ['resolveImport', () => api.resolveImport([{ name: 'vue', spec: '^3', kind: 'dependencies' }]), 'POST', '/import/resolve', { dependencies: [{ name: 'vue', spec: '^3', kind: 'dependencies' }] }],
    ['importProjects', () => api.importProjects([{ url: 'u', type: 'component' }], ['T']), 'POST', '/import', { projects: [{ url: 'u', type: 'component' }], tags: ['T'] }],
    ['variants', () => api.variants(), 'GET', '/variants'],
    ['createVariant', () => api.createVariant({ name: 'v' }), 'POST', '/variants', { name: 'v' }],
    ['updateVariant', () => api.updateVariant('v', { infoTolerance: 1 }), 'PUT', '/variants/v', { infoTolerance: 1 }],
    ['deleteVariant', () => api.deleteVariant('v'), 'DELETE', '/variants/v'],
    ['linkProject', () => api.linkProject('v', 'p'), 'POST', '/variants/v/projects', { projectId: 'p' }],
    ['unlinkProject', () => api.unlinkProject('v', 'p'), 'DELETE', '/variants/v/projects/p'],
    ['evaluate', () => api.evaluate({ variantId: 'all' }), 'POST', '/evaluate', { variantId: 'all' }],
    ['job', () => api.job('j'), 'GET', '/jobs/j'],
    ['currentJob', () => api.currentJob(), 'GET', '/jobs/current'],
  ];

  it('has a case for every wrapper', () => {
    expect(cases.map(([name]) => name).sort()).toEqual(Object.keys(api).sort());
  });

  it.each(cases)('%s sends its request and returns the answer', async (_name, call, method, path, body) => {
    const f = vi.fn(async () => json({ answer: 1 }));
    vi.stubGlobal('fetch', f);
    expect(await call()).toEqual({ answer: 1 });
    expect(f).toHaveBeenCalledWith(`./api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  });
});

describe('translated server errors', () => {
  afterEach(() => setErrorTranslation(() => undefined));

  it('replaces the message of a known code and keeps the others', async () => {
    setErrorTranslation((code) => (code === 'busy' ? 'Bitte warten' : undefined));
    const failing = (error: string) => (async () => json({ error, message: 'From the server' }, 409)) as unknown as typeof fetch;
    await expect(request('DELETE', '/x', undefined, failing('busy'))).rejects.toMatchObject({ code: 'busy', message: 'Bitte warten' });
    await expect(request('DELETE', '/x', undefined, failing('duplicate'))).rejects.toMatchObject({ message: 'From the server' });
  });
});
