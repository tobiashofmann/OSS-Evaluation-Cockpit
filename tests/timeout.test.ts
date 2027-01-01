// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseTimeout, UsageError } from '../src/cli/main';
import { runRules } from '../src/core/engine';
import { HttpError, RequestTimeoutError } from '../src/core/errors';
import { RuleRegistry } from '../src/core/registry';
import { createProvider } from '../src/providers';
import { GitHubProvider, githubClient } from '../src/providers/github';
import { gitlabClient } from '../src/providers/gitlab';
import { HttpClient } from '../src/providers/http';
import { precheck } from '../src/providers/precheck';
import { DEFAULT_TIMEOUT_MS, withTimeout } from '../src/providers/timeout';
import { rule30 } from '../src/rules/rule30';
import { ctxOf, fakeProvider, ruleConfig } from './helpers';

/** A server that never answers. */
const silent: typeof fetch = () => new Promise<Response>(() => undefined);
/** A server that sends the headers and the start of the body, then nothing. */
const stalledBody: typeof fetch = async () =>
  new Response(new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode('{"a":')) }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } });
const github = (fetch: typeof globalThis.fetch) => githubClient('secret-token', 'https://github.com', { throttle: false, fetch, timeoutMs: 30 });

afterEach(() => vi.unstubAllGlobals());

describe('withTimeout', () => {
  it('uses 30 seconds by default', () => {
    expect(DEFAULT_TIMEOUT_MS).toBe(30_000);
  });

  it('returns status, headers, body and url of an answer in time', async () => {
    const answer = new Response('{"x":1}', { status: 201, headers: { 'x-next-page': '2' } });
    Object.defineProperty(answer, 'url', { value: 'https://x/final' });
    const res = await withTimeout(async () => answer, 1000)('https://x/a');
    expect([res.status, res.headers.get('x-next-page'), res.url, await res.json()]).toEqual([201, '2', 'https://x/final', { x: 1 }]);
  });

  it('keeps a response without a body (204)', async () => {
    const res = await withTimeout(async () => new Response(null, { status: 204 }), 1000)('https://x/a');
    expect([res.status, await res.text()]).toEqual([204, '']);
  });

  it('fails with method and address, without the query, and aborts the request', async () => {
    let signal: AbortSignal | undefined;
    const fetch: typeof globalThis.fetch = (_input, init) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>(() => undefined);
    };
    const failure = withTimeout(fetch, 20)('https://x/a/b?token=1', { method: 'POST' });
    await expect(failure).rejects.toThrow(new RequestTimeoutError('No complete answer within 0.02 s: POST https://x/a/b'));
    expect(signal?.aborted).toBe(true);
  });

  it('also limits the time to read the body', async () => {
    await expect(withTimeout(stalledBody, 20)(new URL('https://x/a'))).rejects.toBeInstanceOf(RequestTimeoutError);
  });

  it('passes other errors through and still honours the signal of the caller', async () => {
    await expect(withTimeout(async () => { throw new TypeError('offline'); }, 1000)('https://x')).rejects.toThrow('offline');
    const aborted: typeof globalThis.fetch = async (_input, init) => { init!.signal!.throwIfAborted(); return new Response('ok'); };
    await expect(withTimeout(aborted, 1000)('https://x', { signal: AbortSignal.abort(new Error('stop')) })).rejects.toThrow('stop');
  });
});

describe('time limit of the API clients', () => {
  it('applies to GitHub REST, pagination and GraphQL without leaking the token', async () => {
    const api = github(silent);
    for (const call of [api.get('/repos/o/r'), api.getAll('/repos/o/r/pulls'), api.graphql('query { viewer { login } }', {})]) {
      const error = await call.then(() => undefined, (e: unknown) => e);
      expect(error).toBeInstanceOf(RequestTimeoutError);
      expect((error as Error).message).toContain('https://api.github.com/');
      expect((error as Error).message).not.toContain('secret-token');
    }
  });

  it('does not turn a stalled GitHub answer into empty data', async () => {
    await expect(github(stalledBody).get('/repos/o/r')).rejects.toBeInstanceOf(RequestTimeoutError);
  });

  it('applies to GitLab', async () => {
    await expect(gitlabClient('t', 'https://gitlab.com', { fetch: silent, timeoutMs: 20 }).get('/projects/1')).rejects.toBeInstanceOf(RequestTimeoutError);
  });

  it('does not count the wait for a rate limit', async () => {
    let calls = 0;
    const fetch: typeof globalThis.fetch = async () => (++calls === 1 ? new Response('', { status: 429, headers: { 'retry-after': '1' } }) : new Response('{"ok":true}'));
    const client = new HttpClient({ baseUrl: 'https://x', fetch, timeoutMs: 30, sleep: () => new Promise((r) => setTimeout(r, 80)) });
    expect((await client.get('/a')).data).toEqual({ ok: true });
  });

  it('is passed on by createProvider', async () => {
    vi.stubGlobal('fetch', silent);
    for (const platform of ['github', 'gitlab'] as const) {
      const provider = createProvider({ platform, owner: 'o', repo: 'r' }, undefined, { token: 't', gitlab_token: 't' }, 20);
      await expect(provider.getProject()).rejects.toBeInstanceOf(RequestTimeoutError);
    }
  });

  it('marks a project that does not answer as not readable', async () => {
    const result = await precheck(new GitHubProvider('o', 'r', github(silent)));
    expect(result).toEqual({ ok: false, reason: 'Project could not be read. No complete answer within 0.03 s: GET https://api.github.com/repos/o/r', status: 504 });
  });

  it('applies to the requests a rule makes itself, as "not determinable"', async () => {
    const ctx = ctxOf(fakeProvider());
    ctx.services = { fetch: silent, timeoutMs: 20 };
    await expect(rule30.run(ctx, ruleConfig('rule30'))).rejects.toThrow(/Scorecard: No complete answer within 0.02 s/);
  });

  it('is reported by the engine with its message, as a server error', async () => {
    const registry = new RuleRegistry();
    registry.register({ id: 'rule1', platforms: ['github'], run: async () => { throw new RequestTimeoutError('No complete answer within 30 s: GET https://x'); } });
    const [result] = await runRules(ctxOf(fakeProvider()), { rules: { rule1: ruleConfig('rule1') } }, registry);
    expect(result).toMatchObject({ result: false, error: 'No complete answer within 30 s: GET https://x' });
    expect(new RequestTimeoutError('x')).toBeInstanceOf(HttpError);
    expect(new RequestTimeoutError('x').status).toBe(504);
  });
});

describe('--timeout', () => {
  it('reads seconds and returns milliseconds', () => {
    expect(parseTimeout(undefined)).toBeUndefined();
    expect(parseTimeout('45')).toBe(45_000);
    for (const bad of ['0', '-1', '1.5', '3601', 'x']) expect(() => parseTimeout(bad)).toThrow(UsageError);
  });
});
