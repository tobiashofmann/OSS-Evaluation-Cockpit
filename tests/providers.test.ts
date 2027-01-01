// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { HttpError, NotDeterminableError } from '../src/core/errors';
import { GitHubProvider, encodePath, githubClient } from '../src/providers/github';
import { GitLabProvider, gitlabClient, normalizeLicense } from '../src/providers/gitlab';
import { HttpClient } from '../src/providers/http';
import { createProvider } from '../src/providers';
import { precheck } from '../src/providers/precheck';

type Route = { status?: number; body?: unknown; headers?: Record<string, string> };

/** Fake fetch: routes are matched by "METHOD path?query-prefix" in insertion order. */
function fakeFetch(routes: Record<string, Route | Route[]>, calls: string[] = []): typeof fetch {
  const counters = new Map<string, number>();
  return (async (input: string | URL, init?: RequestInit) => {
    const u = new URL(String(input));
    const key = `${init?.method ?? 'GET'} ${u.pathname}${u.search}`;
    calls.push(key);
    const hit = Object.keys(routes).filter((r) => key.startsWith(r)).sort((a, b) => b.length - a.length)[0];
    if (!hit) return new Response('not found', { status: 404 });
    const r = routes[hit]!;
    const n = counters.get(hit) ?? 0;
    counters.set(hit, n + 1);
    const route = Array.isArray(r) ? (r[Math.min(n, r.length - 1)] as Route) : r;
    return new Response(route.body === undefined ? '' : JSON.stringify(route.body), { status: route.status ?? 200, headers: { 'content-type': 'application/json; charset=utf-8', ...route.headers } });
  }) as typeof fetch;
}

const noSleep = async () => undefined;
const gh = (routes: Record<string, Route | Route[]>, calls?: string[], web: Record<string, Route | Route[]> = {}) =>
  new GitHubProvider('o', 'r', githubClient('t', 'https://github.com', { throttle: false, fetch: fakeFetch(routes, calls) }), 'https://github.com', fakeFetch(web, calls));
const WIKI_REFS = 'GET /o/r.wiki.git/info/refs?service=git-upload-pack';
const gl = (routes: Record<string, Route | Route[]>) =>
  new GitLabProvider('g/s', 'p', gitlabClient('t', 'https://gitlab.com', { fetch: fakeFetch(routes), sleep: noSleep }), 'https://gitlab.com');

describe('HttpClient', () => {
  it('retries on 429 using Retry-After and then succeeds', async () => {
    const slept: number[] = [];
    const c = new HttpClient({
      baseUrl: 'https://x/api',
      fetch: fakeFetch({ 'GET /api/a': [{ status: 429, headers: { 'retry-after': '2' } }, { body: { ok: 1 } }] }),
      sleep: async (ms) => void slept.push(ms),
    });
    expect((await c.get<{ ok: number }>('/a')).data.ok).toBe(1);
    expect(slept).toEqual([2000]);
  });
  it('gives up after maxRetries and when the wait is too long', async () => {
    const always = fakeFetch({ 'GET /a': { status: 429 } });
    await expect(new HttpClient({ baseUrl: 'https://x', fetch: always, sleep: noSleep, maxRetries: 1 }).get('/a')).rejects.toMatchObject({ status: 429 });
    const longWait = fakeFetch({ 'GET /a': { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 7200) } } });
    await expect(new HttpClient({ baseUrl: 'https://x', fetch: longWait, sleep: noSleep }).get('/a')).rejects.toMatchObject({ status: 429 });
  });
  it('throws HttpError for other statuses and keeps non-JSON bodies as text', async () => {
    const f = new Response('plain', { status: 200 });
    const c = new HttpClient({ baseUrl: 'https://x', fetch: (async () => f) as unknown as typeof fetch });
    expect((await c.get('/t')).data).toBe('plain');
    await expect(new HttpClient({ baseUrl: 'https://x', fetch: fakeFetch({}) }).get('/missing')).rejects.toBeInstanceOf(HttpError);
  });
  it('follows GitHub Link and GitLab x-next-page pagination, and sends POST bodies', async () => {
    const calls: string[] = [];
    const f = fakeFetch(
      {
        'GET /l?per_page=100': { body: [1], headers: { link: '<https://x/l2>; rel="next"' } },
        'GET /l2': { body: [2] },
        'GET /g?per_page=100': { body: [1], headers: { 'x-next-page': '2' } },
        'GET /g?per_page=100&page=2': { body: [2] },
        'POST /p': { body: { echo: true } },
      },
      calls,
    );
    const c = new HttpClient({ baseUrl: 'https://x', fetch: f });
    expect(await c.getAll('/l')).toEqual([1, 2]);
    expect(await c.getAll('/g')).toEqual([1, 2]);
    expect((await c.request('POST', '/p', {}, { a: 1 })).data).toEqual({ echo: true });
  });
});

describe('GitHubProvider', () => {
  const repo = {
    default_branch: 'main', forks: 12, stargazers_count: 30, subscribers_count: 5, archived: false, disabled: false, private: false, fork: false,
    created_at: '2020-01-01T00:00:00Z', pushed_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-02T00:00:00Z', license: { spdx_id: 'MIT' },
    has_wiki: true, homepage: 'https://h.example', description: 'd', owner: { login: 'o', type: 'Organization' }, permissions: { admin: true },
  };
  it('normalizes the project and caches it', async () => {
    const calls: string[] = [];
    const p = gh({ 'GET /repos/o/r': { body: repo } }, calls);
    const a = await p.getProject();
    await p.getProject();
    expect(a).toMatchObject({ forks: 12, stars: 30, watchers: 5, license: 'MIT', ownerIsOrg: true, isPublic: true, isAdmin: true, host: 'github.com' });
    expect(calls).toHaveLength(1);
    expect(await p.getLastCodeActivity()).toBe('2026-01-01T00:00:00Z');
  });
  it('detects wiki pages over git smart HTTP without a token', async () => {
    const calls: string[] = [];
    const withPages = gh({ 'GET /repos/o/r': { body: repo } }, calls, { [WIKI_REFS]: { status: 200 } });
    expect(await withPages.hasWikiPages()).toBe(true);
    await withPages.hasWikiPages();
    expect(calls.filter((c) => c === WIKI_REFS)).toHaveLength(1);
    expect(await gh({ 'GET /repos/o/r': { body: repo } }, [], { [WIKI_REFS]: { status: 401 } }).hasWikiPages()).toBe(false);
    expect(await gh({ 'GET /repos/o/r': { body: repo } }).hasWikiPages()).toBe(false);
  });
  it('skips the wiki request when the wiki is disabled', async () => {
    const calls: string[] = [];
    expect(await gh({ 'GET /repos/o/r': { body: { ...repo, has_wiki: false } } }, calls, { [WIKI_REFS]: { status: 200 } }).hasWikiPages()).toBe(false);
    expect(calls).not.toContain(WIKI_REFS);
  });
  it('cannot tell wiki pages of a private repository or on an unexpected status', async () => {
    const priv = gh({ 'GET /repos/o/r': { body: { ...repo, private: true } } }, [], { [WIKI_REFS]: { status: 401 } });
    await expect(priv.hasWikiPages()).rejects.toBeInstanceOf(NotDeterminableError);
    const down = gh({ 'GET /repos/o/r': { body: repo } }, [], { [WIKI_REFS]: { status: 503 } });
    await expect(down.hasWikiPages()).rejects.toBeInstanceOf(NotDeterminableError);
  });
  it('reads at most 3 pages of releases, once for both answers', async () => {
    const calls: string[] = [];
    const body = Array.from({ length: 100 }, (_, i) => ({ tag_name: `v${i}`, published_at: 'x' }));
    const next = { link: '<https://api.github.com/repos/o/r/releases?per_page=100&page=2>; rel="next"' };
    const p = gh({ 'GET /repos/o/r/releases': { body, headers: next } }, calls);
    expect(await p.listReleases()).toHaveLength(300);
    expect(await p.releasesCapped()).toBe(true);
    expect(calls).toHaveLength(3);
    const few = gh({ 'GET /repos/o/r/releases': { body } });
    expect(await few.releasesCapped()).toBe(false);
  });
  it('treats NOASSERTION as no license', async () => {
    const p = gh({ 'GET /repos/o/r': { body: { ...repo, license: { spdx_id: 'NOASSERTION' } } } });
    expect((await p.getProject()).license).toBeUndefined();
  });
  it('lists branches, contributors, releases (without drafts) and issues (without PRs)', async () => {
    const p = gh({
      'GET /repos/o/r/branches': { body: [{ name: 'main', protected: true }, { name: 'dev' }] },
      'GET /repos/o/r/contributors': { body: [{ login: 'a', type: 'User', contributions: 7 }, { login: 'dependabot[bot]', type: 'Bot' }] },
      'GET /repos/o/r/releases': { body: [{ tag_name: 'v1', draft: false, prerelease: true, published_at: 'x', body: ' notes ' }, { tag_name: 'v3', body: '  ' }, { tag_name: 'v2', draft: true }] },
      'GET /search/issues?q=repo%3Ao%2Fr%20is%3Aissue%20updated%3A%3E%3D2026-01-01%20is%3Aopen': { body: { total_count: 1 } },
      'GET /search/issues?q=repo%3Ao%2Fr%20updated%3A%3E%3D2026-01-01%20is%3Aopen': { body: { total_count: 2 } },
      'GET /search/issues?q=repo%3Ao%2Fr%20updated': { body: { total_count: 9 } },
      'GET /search/issues': { body: { total_count: 4 } },
    });
    expect(await p.listBranches()).toEqual([{ name: 'main', protected: true }, { name: 'dev', protected: false }]);
    expect((await p.listContributors()).map((c) => [c.isBot, c.contributions])).toEqual([[false, 7], [true, 0]]);
    expect(await p.listReleases()).toEqual([{ name: 'v1', prerelease: true, publishedAt: 'x', hasNotes: true }, { name: 'v3', prerelease: false, publishedAt: undefined, hasNotes: false }]);
    expect(await p.countIssuesSince('2026-01-01T00:00:00Z')).toEqual({ open: 1, total: 4 });
    expect(await p.countIssuesSince('2026-01-01T00:00:00Z', true)).toEqual({ open: 2, total: 9 });
    const disabled = gh({ 'GET /search/issues': { status: 410 } });
    expect(await disabled.countIssuesSince('2026-01-01T00:00:00Z')).toEqual({ open: 0, total: 0 });
    await expect(gh({ 'GET /search/issues': { status: 500 } }).countIssuesSince('2026-01-01T00:00:00Z')).rejects.toMatchObject({ status: 500 });
  });
  it('reads files, directories, readme and pages; 404 maps to null/empty', async () => {
    const p = gh({
      'GET /repos/o/r/contents/SUPPORT.md': { body: { type: 'file', name: 'SUPPORT.md', size: 10 } },
      'GET /repos/o/r/contents/docs': { body: [{ name: 'a.md', path: 'docs/a.md', type: 'file', size: 1 }, { name: 'sub', path: 'docs/sub', type: 'dir' }] },
      'GET /repos/o/r/readme': { body: { content: Buffer.from('hello').toString('base64') } },
      'GET /repos/o/r/pages': { body: { html_url: 'https://pages' } },
    });
    expect(await p.getFile('SUPPORT.md')).toMatchObject({ size: 10 });
    expect(await p.getFile('docs')).toBeNull();
    expect((await p.listDir('docs')).map((e) => e.type)).toEqual(['file', 'dir']);
    expect(await p.getReadmeText()).toBe('hello');
    expect(await p.getPagesUrl()).toEqual({ url: 'https://pages', ready: true }); // no status (Actions deployment)
    for (const [status, ready] of [['built', true], ['building', true], [null, true], ['errored', false]] as const) {
      const pg = gh({ 'GET /repos/o/r/pages': { body: { html_url: 'https://pages', status } } });
      expect(await pg.getPagesUrl(), String(status)).toEqual({ url: 'https://pages', ready });
    }
    const none = gh({});
    expect(await none.getFile('x')).toBeNull();
    expect(await none.listDir('x')).toEqual([]);
    expect(await none.getReadmeText()).toBeNull();
    expect(await none.getPagesUrl()).toBeNull();
  });
  it('rethrows non-404 errors from file access', async () => {
    const p = gh({ 'GET /repos/o/r/contents/': { status: 500 } });
    await expect(p.getFile('a')).rejects.toMatchObject({ status: 500 });
  });
  it('maps the community profile', async () => {
    const p = gh({ 'GET /repos/o/r/community/profile': { body: { health_percentage: 85, description: 'x', files: { readme: {}, license: null } } } });
    const h = await p.getCommunityHealth();
    expect(h.healthPercentage).toBe(85);
    expect(h.files).toMatchObject({ readme: true, license: false, description: true });
  });
  it('reads branch protection and tolerates missing admin rights', async () => {
    const base = { 'GET /repos/o/r': { body: repo } };
    const full = gh({
      ...base,
      'GET /repos/o/r/branches/main/protection': { body: { required_pull_request_reviews: { required_approving_review_count: 2 }, allow_force_pushes: { enabled: false }, allow_deletions: { enabled: false } } },
      'GET /repos/o/r/branches/main': { body: { protected: true } },
    });
    expect(await full.getDefaultBranchProtection()).toEqual({ protected: true, requiredApprovals: 2, allowForcePushes: false, allowDeletions: false });
    const noAdmin = gh({ ...base, 'GET /repos/o/r/branches/main/protection': { status: 403 }, 'GET /repos/o/r/branches/main': { body: { protected: true } } });
    expect(await noAdmin.getDefaultBranchProtection()).toEqual({ protected: true });
    const open = gh({ ...base, 'GET /repos/o/r/branches/main': { body: { protected: false } } });
    expect(await open.getDefaultBranchProtection()).toEqual({ protected: false, rulesetProtected: false });
    const broken = gh({ ...base, 'GET /repos/o/r/branches/main/protection': { status: 500 }, 'GET /repos/o/r/branches/main': { body: { protected: true } } });
    await expect(broken.getDefaultBranchProtection()).rejects.toMatchObject({ status: 500 });
  });
  it('uses the Enterprise API path', () => {
    expect(githubClient('t', 'https://ghe.example/').baseUrl).toBe('https://ghe.example/api/v3');
    expect(githubClient('t').baseUrl).toBe('https://api.github.com');
    expect(encodePath('.github/a b.md')).toBe('.github/a%20b.md');
  });
});

describe('GitLabProvider', () => {
  const project = {
    default_branch: 'main', forks_count: 3, star_count: 4, archived: false, visibility: 'public', created_at: '2021-01-01T00:00:00Z',
    last_activity_at: '2026-02-01T00:00:00Z', license: { key: 'mit' }, wiki_enabled: true, description: 'desc', namespace: { full_path: 'g/s', kind: 'group' },
  };
  const P = 'GET /api/v4/projects/g%2Fs%2Fp';
  const PROJ = `${P}?license=true`;
  it('normalizes the project', async () => {
    const p = gl({ [PROJ]: { body: project } });
    expect(await p.getProject()).toMatchObject({ forks: 3, stars: 4, license: 'MIT', topNamespace: 'g', ownerIsOrg: true, isFork: false, disabled: false, host: 'gitlab.com' });
  });
  it('maps license keys and detects forks', async () => {
    expect(normalizeLicense('apache-2.0')).toBe('Apache-2.0');
    expect(normalizeLicense('epl-2.0')).toBe('EPL-2.0');
    expect(normalizeLicense('weird')).toBe('weird');
    expect(normalizeLicense(undefined)).toBeUndefined();
    const p = gl({ [PROJ]: { body: { ...project, license: { key: 'other' }, forked_from_project: { id: 1 } } } });
    const info = await p.getProject();
    expect(info.isFork).toBe(true);
    expect(info.license).toBeUndefined();
  });
  it('counts issues with one statistics request, also above 10,000', async () => {
    const calls: string[] = [];
    const routes = { [`${P}/issues_statistics?updated_after=s`]: { body: { statistics: { counts: { all: 40000, closed: 15000, opened: 25000 } } } } };
    const p = new GitLabProvider('g/s', 'p', gitlabClient('t', 'https://gitlab.com', { fetch: fakeFetch(routes, calls), sleep: noSleep }), 'https://gitlab.com');
    expect(await p.countIssuesSince('s')).toEqual({ open: 25000, total: 40000 });
    expect(calls).toHaveLength(1);
  });
  it('does not take an answer without numbers for zero issues', async () => {
    for (const body of [{}, { statistics: { counts: { all: 1 } } }]) await expect(gl({ [`${P}/issues_statistics`]: { body } }).countIssuesSince('s')).rejects.toBeInstanceOf(NotDeterminableError);
  });
  it('reads at most 3 pages of releases', async () => {
    const body = Array.from({ length: 100 }, (_, i) => ({ tag_name: `v${i}`, released_at: 'x' }));
    const p = gl({ [`${P}/releases`]: { body, headers: { 'x-next-page': '2' } } });
    expect(await p.listReleases()).toHaveLength(300);
    expect(await p.releasesCapped()).toBe(true);
    expect(await gl({ [`${P}/releases`]: { body } }).releasesCapped()).toBe(false);
  });
  it('lists branches, contributors (bots by name) and releases', async () => {
    const p = gl({
      [`${P}/repository/branches?`]: { body: [{ name: 'main', protected: true }] },
      [`${P}/repository/contributors`]: { body: [{ name: 'Ann', commits: 12 }, { name: 'renovate-bot' }] },
      [`${P}/releases`]: { body: [{ tag_name: 'v1', released_at: 'd', description: 'Fixed' }, { tag_name: 'v2', upcoming_release: true }] },
    });
    expect(await p.listBranches()).toEqual([{ name: 'main', protected: true }]);
    expect((await p.listContributors()).map((c) => [c.isBot, c.contributions])).toEqual([[false, 12], [true, 0]]);
    expect(await p.listReleases()).toEqual([{ name: 'v1', prerelease: false, publishedAt: 'd', hasNotes: true }]);
  });
  it('reads files, dirs, README, commits, pages and wiki', async () => {
    const p = gl({
      [PROJ]: { body: project },
      [`${P}/repository/files/SUPPORT.md?`]: { body: { file_name: 'SUPPORT.md', size: 5 } },
      [`${P}/repository/tree?per_page=100&ref=main`]: { body: [{ name: 'README.rst', path: 'README.rst', type: 'blob' }] },
      [`${P}/repository/files/README.rst/raw`]: { body: 'text readme' },
      [`${P}/repository/commits`]: { body: [{ committed_date: '2026-03-01' }] },
      [`${P}/pages`]: { body: { url: 'https://pg' } },
      [`${P}/wikis`]: { body: [{ slug: 'home' }] },
    });
    expect(await p.getFile('SUPPORT.md')).toMatchObject({ size: 5 });
    expect(await p.getFile('nope')).toBeNull();
    expect(await p.getReadmeText()).toBe('text readme');
    expect(await p.getLastCodeActivity()).toBe('2026-03-01');
    expect(await p.getPagesUrl()).toEqual({ url: 'https://pg', ready: true });
    expect(await p.hasWikiPages()).toBe(true);
    expect(await p.listDir('missing')).toEqual([]);
  });
  it('returns null without README, null pages on 403, no wiki when disabled', async () => {
    const p = gl({ [PROJ]: { body: { ...project, wiki_enabled: false } }, [`${P}/pages`]: { status: 403 } });
    expect(await p.getReadmeText()).toBeNull();
    expect(await p.getPagesUrl()).toBeNull();
    expect(await p.hasWikiPages()).toBe(false);
  });
  it('computes the community health as met items / 7', async () => {
    const p = gl({
      [PROJ]: { body: project },
      [`${P}/repository/tree?per_page=100&ref=main`]: { body: [{ name: 'README.md', path: 'README.md', type: 'blob' }, { name: 'CONTRIBUTING.md', path: 'CONTRIBUTING.md', type: 'blob' }] },
      [`${P}/repository/tree?per_page=100&path=.gitlab%2Fissue_templates`]: { body: [{ name: 'bug.md', path: 'x', type: 'blob' }] },
    });
    const h = await p.getCommunityHealth();
    expect(h.files).toMatchObject({ description: true, readme: true, license: true, contributing: true, code_of_conduct: false, issue_template: true, pull_request_template: false });
    expect(h.healthPercentage).toBe(Math.round((5 / 7) * 100));
  });
  it('reads default branch protection incl. force-push flag', async () => {
    const base = { [PROJ]: { body: project } };
    const prot = gl({ ...base, [`${P}/repository/branches/main`]: { body: { protected: true } }, [`${P}/protected_branches/main`]: { body: { allow_force_push: false } } });
    expect(await prot.getDefaultBranchProtection()).toEqual({ protected: true, allowDeletions: false, allowForcePushes: false });
    const noRole = gl({ ...base, [`${P}/repository/branches/main`]: { body: { protected: true } }, [`${P}/protected_branches/main`]: { status: 403 } });
    expect((await noRole.getDefaultBranchProtection()).allowForcePushes).toBeUndefined();
    const open = gl({ ...base, [`${P}/repository/branches/main`]: { body: { protected: false } } });
    expect((await open.getDefaultBranchProtection()).protected).toBe(false);
  });
});

describe('precheck and createProvider', () => {
  it('reports 404 and other HTTP errors without throwing', async () => {
    expect(await precheck(gh({ 'GET /repos/o/r': { body: {} } }))).toEqual({ ok: true });
    expect(await precheck(gh({}))).toEqual({ ok: false, reason: 'Project not found or no access (404)', status: 404 });
    expect(await precheck(gh({ 'GET /repos/o/r': { status: 500 } }))).toMatchObject({ ok: false, reason: expect.stringContaining('500') });
  });
  it('rethrows unexpected errors', async () => {
    const boom = { getProject: () => Promise.reject(new TypeError('x')) } as never;
    await expect(precheck(boom)).rejects.toBeInstanceOf(TypeError);
  });
  it('creates the provider matching the platform', () => {
    expect(createProvider({ platform: 'github', owner: 'o', repo: 'r' }, undefined, {}).platform).toBe('github');
    expect(createProvider({ platform: 'gitlab', owner: 'g', repo: 'r' }, 'https://gl.example', { gitlab_token: 'x' }).platform).toBe('gitlab');
  });
});

describe('GitHubProvider.countBoards', () => {
  const boards = (projectsV2: unknown) => gh({ 'POST /graphql': { body: { data: { repository: { projectsV2 } } } } });

  it('ignores null entries in the board list', async () => {
    const p = boards({ totalCount: 3, nodes: [{ closed: false }, null, { closed: true }] });
    expect(await p.countBoards(false)).toBe(1);
    expect(await p.countBoards(true)).toBe(2);
    expect(await boards({ totalCount: 1, nodes: [null] }).countBoards(true)).toBe(0);
  });

  it('is not determinable if the response has no board list', async () => {
    await expect(boards(null).countBoards(false)).rejects.toBeInstanceOf(NotDeterminableError);
    await expect(boards({ totalCount: 0 }).countBoards(false)).rejects.toBeInstanceOf(NotDeterminableError);
  });
});

describe('README requests', () => {
  it('reads the README once per provider on GitHub', async () => {
    const calls: string[] = [];
    const provider = gh({ 'GET /repos/o/r/readme': { body: { content: Buffer.from('hello').toString('base64') } } }, calls);
    expect(await Promise.all([provider.getReadmeText(), provider.getReadmeText()])).toEqual(['hello', 'hello']);
    expect(await provider.getReadmeText()).toBe('hello');
    expect(calls).toHaveLength(1);
  });

  it('lists the GitLab repository once per provider', async () => {
    let lists = 0;
    const provider = gl({});
    provider.listDir = async () => { lists++; return []; };
    expect(await Promise.all([provider.getReadmeText(), provider.getReadmeText()])).toEqual([null, null]);
    expect(lists).toBe(1);
  });
});

describe('unreachable host', () => {
  const failing = (error: unknown): typeof fetch => async () => { throw error; };
  const client = (error: unknown) => new HttpClient({ baseUrl: 'https://gitlab.com/api/v4', fetch: failing(error) });

  it('is an HttpError 503 that names the request and the cause', async () => {
    const dns = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
    await expect(client(dns).get('/projects/1')).rejects.toMatchObject({ status: 503, message: 'Network error for GET https://gitlab.com/api/v4/projects/1: ENOTFOUND' });
    await expect(client(Object.assign(new TypeError('fetch failed'), { cause: { message: 'socket closed' } })).get('/a')).rejects.toThrow('socket closed');
    await expect(client(new TypeError('fetch failed')).get('/a')).rejects.toThrow(/: fetch failed$/);
    await expect(client('boom').get('/a')).rejects.toThrow(/: boom$/);
  });
  it('keeps the status of an HttpError raised while sending', async () => {
    await expect(client(new HttpError(502, 'refused')).get('/a')).rejects.toMatchObject({ status: 502, message: 'refused' });
  });
  it('makes the project not readable instead of throwing', async () => {
    const provider = new GitLabProvider('o', 'r', gitlabClient(undefined, 'https://gitlab.com', { fetch: failing(new TypeError('fetch failed')) }));
    expect(await precheck(provider)).toEqual({ ok: false, reason: 'Project could not be read (HTTP 503)', status: 503 });
  });
});
