// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdtemp, writeFile } from 'node:fs/promises';
import { createServer, type IncomingHttpHeaders, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { neededTokens } from '../src/cli/main';
import { HttpError } from '../src/core/errors';
import { tokenFor, tokenVariable } from '../src/core/tokens';
import { ConfigError, requireTokens, validateConfigData, validateReposData, type ReposFile } from '../src/core/validate';
import { createProvider } from '../src/providers';
import { githubClient } from '../src/providers/github';
import { gitlabClient } from '../src/providers/gitlab';
import { HttpClient } from '../src/providers/http';
import { referenceConfig } from './helpers';

const repo = (extra: Partial<ReposFile['repos'][number]> = {}) => ({ name: 'x', type: 'component' as const, owner: 'o', repo: 'r', ...extra });
const json = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers } });

describe('token variables', () => {
  it('uses token and gitlab_token only for the public hosts of their platform', () => {
    expect(tokenVariable('github')).toBe('token');
    expect(tokenVariable('github', 'https://GitHub.com/')).toBe('token');
    expect(tokenVariable('gitlab')).toBe('gitlab_token');
    expect(tokenVariable('gitlab', 'https://gitlab.com:443')).toBe('gitlab_token');
    // The other platform's public host is a foreign host.
    expect(tokenVariable('github', 'https://gitlab.com')).toBe('token__gitlab_com');
    expect(tokenVariable('gitlab', 'https://github.com')).toBe('gitlab_token__github_com');
  });

  it('names a variable per custom host, with the port', () => {
    expect(tokenVariable('github', 'https://GitHub.Example.com/path')).toBe('token__github_example_com');
    expect(tokenVariable('github', 'https://github.example.com:8443')).toBe('token__github_example_com___8443');
    expect(tokenVariable('gitlab', 'https://git-lab.corp.example')).toBe('gitlab_token__git__lab_corp_example');
  });

  it('never gives two hosts the same variable', () => {
    const hosts = [
      'github.example.com', 'github-example.com', 'github.example-com', 'github--example.com', 'a.b-c', 'a-b.c', 'a--b.c', 'a.b.c',
      'host.example:8443', 'host.example.8443x', 'host-example:8443', 'www.github.com', 'github.com.evil.example',
    ];
    const names = hosts.map((h) => tokenVariable('github', `https://${h}`));
    expect(new Set(names).size).toBe(hosts.length);
    expect(names).not.toContain('token');
  });

  it('rejects anything but a nameable https URL', () => {
    for (const url of ['http://github.com', 'http://github.example.com', 'ftp://x.example', 'not a url', 'https://[::1]', 'https://my_host.example', 'https://host.example.', 'https://-x.example']) {
      expect(() => tokenVariable('github', url), url).toThrow(ConfigError);
    }
  });

  it('never falls back to another token', () => {
    const env = { token: 'PUBLIC', gitlab_token: 'GL', token__github_example_com: 'OWN' };
    expect(tokenFor('github', undefined, env)).toBe('PUBLIC');
    expect(tokenFor('github', 'https://github.example.com', env)).toBe('OWN');
    expect(tokenFor('github', 'https://github-example.com', env)).toBeUndefined();
    expect(tokenFor('gitlab', 'https://gitlab.example.com', env)).toBeUndefined();
  });
});

describe('required tokens', () => {
  it('names the missing variable of a custom host and stops before any request', () => {
    const repos = { repos: [repo(), repo({ baseUrl: 'https://github.example.com' }), repo({ platform: 'gitlab', baseUrl: 'https://gitlab.example.com' })] };
    expect(() => requireTokens(repos, { token: 'a', gitlab_token: 'b' })).toThrow(/"token__github_example_com".*https:\/\/github\.example\.com[\s\S]*"gitlab_token__gitlab_example_com"/);
    expect(() => requireTokens(repos, { token: 'a', token__github_example_com: 'c', gitlab_token__gitlab_example_com: 'd' })).not.toThrow();
  });

  it('does not ask for the public token if no repository is on the public host', () => {
    expect(() => requireTokens({ repos: [repo({ baseUrl: 'https://github.example.com' })] }, { token__github_example_com: 'c' })).not.toThrow();
  });

  it('reads the Keychain only for public hosts in use', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cockpit-tok-'));
    const write = async (repos: unknown[]) => {
      await writeFile(join(dir, 'repos.json'), JSON.stringify({ repos }));
      return neededTokens(join(dir, 'repos.json'));
    };
    expect(await write([{ baseUrl: 'https://github.example.com' }, { platform: 'gitlab', baseUrl: 'https://gitlab.example.com' }])).toEqual([]);
    expect(await write([{ baseUrl: 'https://github.example.com' }, { platform: 'gitlab' }])).toEqual(['gitlab_token']);
  });

  it('accepts only https as baseUrl in repos.json', () => {
    const config = validateConfigData(referenceConfig);
    expect(() => validateReposData({ repos: [repo({ baseUrl: 'http://github.example.com' })] }, config)).toThrow(ConfigError);
    expect(validateReposData({ repos: [repo({ baseUrl: 'https://github.example.com' })] }, config).repos).toHaveLength(1);
  });
});

describe('tokens on the wire', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Records the target and the credentials of every request. */
  function recorder(answer: (url: URL) => Response = () => json({})) {
    const calls: { host: string; sent: string }[] = [];
    const fetch = (async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      calls.push({ host: url.host, sent: JSON.stringify([...new Headers(init?.headers)]) });
      return answer(url);
    }) as typeof globalThis.fetch;
    return { calls, fetch };
  }

  it('never sends the public token to a custom host', async () => {
    const r = recorder();
    vi.stubGlobal('fetch', r.fetch);
    for (const platform of ['github', 'gitlab'] as const) {
      const provider = createProvider({ platform, owner: 'o', repo: 'r' }, 'https://git.example.com', { token: 'PUBLIC', gitlab_token: 'PUBLIC-GL' });
      await provider.getProject();
    }
    expect(r.calls.map((c) => c.host)).toEqual(['git.example.com', 'git.example.com']);
    expect(r.calls.some((c) => c.sent.includes('PUBLIC'))).toBe(false);
  });

  it('sends the token of the host to that host', async () => {
    const r = recorder();
    vi.stubGlobal('fetch', r.fetch);
    await createProvider({ platform: 'github', owner: 'o', repo: 'r' }, 'https://git.example.com', { token__git_example_com: 'OWN' }).getProject();
    expect(r.calls[0]!.sent).toContain('OWN');
  });

  it('does not follow a next-page link to another origin (GitHub)', async () => {
    const r = recorder(() => json([1], { link: '<https://evil.example/next>; rel="next"' }));
    const api = githubClient('SECRET', 'https://github.com', { throttle: false, fetch: r.fetch });
    await expect(api.getAll('/repos/o/r/branches')).rejects.toThrow(/Refused to send a request with a token to https:\/\/evil\.example/);
    expect(r.calls.map((c) => c.host)).toEqual(['api.github.com']);
  });

  it('does not follow a next-page link or an absolute address to another origin (GitLab)', async () => {
    const r = recorder(() => json([1], { link: '<https://evil.example/next>; rel="next"' }));
    const client = gitlabClient('SECRET', 'https://gitlab.com', { fetch: r.fetch });
    await expect(client.getAll('/projects')).rejects.toBeInstanceOf(HttpError);
    await expect(client.get('https://evil.example/x')).rejects.toBeInstanceOf(HttpError);
    await expect(client.get('http://gitlab.com/api/v4/x')).rejects.toBeInstanceOf(HttpError);
    expect(r.calls.map((c) => c.host)).toEqual(['gitlab.com']);
  });
});

describe('redirects of the GitLab client, over real connections', () => {
  const servers: Server[] = [];
  afterEach(async () => {
    await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
  });
  async function listen(handler: RequestListener): Promise<string> {
    const server = createServer(handler);
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }
  const client = (baseUrl: string) => new HttpClient({ baseUrl, headers: { 'private-token': 'SECRET' } });

  it('never reaches another origin', async () => {
    const received: IncomingHttpHeaders[] = [];
    const other = await listen((req, res) => { received.push(req.headers); res.end('{}'); });
    const base = await listen((_req, res) => { res.writeHead(302, { location: `${other}/next` }); res.end(); });
    await expect(client(base).get('/a')).rejects.toThrow(/Refused to send/);
    expect(received).toEqual([]);
  });

  it('follows a redirect within the same origin, with the token', async () => {
    const base = await listen((req, res) => {
      if (req.url === '/a') { res.writeHead(301, { location: 'b' }); return void res.end(); }
      res.end(JSON.stringify({ path: req.url, token: req.headers['private-token'] }));
    });
    expect((await client(base).get('/a')).data).toEqual({ path: '/b', token: 'SECRET' });
  });

  it('gives up after five redirects and never repeats a POST', async () => {
    let calls = 0;
    const base = await listen((_req, res) => { calls++; res.writeHead(307, { location: '/again' }); res.end(); });
    await expect(client(base).get('/a')).rejects.toMatchObject({ status: 307 });
    expect(calls).toBe(6);
    calls = 0;
    await expect(client(base).request('POST', '/a', {}, { q: 1 })).rejects.toMatchObject({ status: 307 });
    expect(calls).toBe(1);
  });
});
