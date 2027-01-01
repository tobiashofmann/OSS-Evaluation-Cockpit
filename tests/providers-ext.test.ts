// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { NotDeterminableError } from '../src/core/errors';
import { GitHubProvider, githubClient } from '../src/providers/github';
import { GitLabProvider, gitlabClient } from '../src/providers/gitlab';

type Route = { status?: number; body?: unknown; headers?: Record<string, string> };
function fakeFetch(routes: Record<string, Route | Route[]>): typeof fetch {
  const counters = new Map<string, number>();
  return (async (input: string | URL, init?: RequestInit) => {
    const u = new URL(String(input));
    const key = `${init?.method ?? 'GET'} ${u.pathname}${u.search}`;
    const hit = Object.keys(routes).filter((r) => key.startsWith(r)).sort((a, b) => b.length - a.length)[0];
    if (!hit) return new Response('nf', { status: 404 });
    const r = routes[hit]!;
    const n = counters.get(hit) ?? 0;
    counters.set(hit, n + 1);
    const route = Array.isArray(r) ? (r[Math.min(n, r.length - 1)] as Route) : r;
    const status = route.status ?? 200;
    return new Response(status === 204 ? null : route.body === undefined ? '' : JSON.stringify(route.body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...route.headers } });
  }) as typeof fetch;
}
const noSleep = async () => undefined;
const repo = { default_branch: 'main', security_and_analysis: { secret_scanning: { status: 'enabled' } } };
const gh = (routes: Record<string, Route | Route[]>) =>
  new GitHubProvider('o', 'r', githubClient('t', 'https://github.com', { throttle: false, fetch: fakeFetch({ 'GET /repos/o/r?': { body: repo }, 'GET /repos/o/r': { body: repo }, ...routes }) }));
const PROJ = { default_branch: 'main', ci_config_path: '' };
const gl = (routes: Record<string, Route | Route[]>) =>
  new GitLabProvider('g', 'p', gitlabClient('t', 'https://gitlab.com', { fetch: fakeFetch({ 'GET /api/v4/projects/g%2Fp?': { body: PROJ }, ...routes }), sleep: noSleep }), 'https://gitlab.com');
const G = 'GET /api/v4/projects/g%2Fp';
const gql = (data: unknown, status = 200): Route => ({ body: data, status });

describe('GitHubProvider (rules 20-39)', () => {
  it('skips issues opened by the team or bots before the limit when asked', async () => {
    const issue = (createdAt: string, authorAssociation: string, typename = 'User') => ({
      createdAt, authorAssociation, author: { login: `a-${createdAt}`, __typename: typename },
      comments: { nodes: [{ createdAt: `r-${createdAt}`, authorAssociation: 'MEMBER', author: { login: 'm', __typename: 'User' } }] },
    });
    const nodes = [issue('2026-05-03T00:00:00Z', 'MEMBER'), issue('2026-05-02T00:00:00Z', 'NONE', 'Bot'), issue('2026-05-01T00:00:00Z', 'NONE')];
    const p = gh({ 'POST /graphql': gql({ data: { repository: { issues: { nodes } } } }) });
    expect(await p.getIssueResponses('2026-01-01T00:00:00Z', 1, { excludeTeam: true })).toEqual([{ createdAt: '2026-05-01T00:00:00Z', firstResponseAt: 'r-2026-05-01T00:00:00Z' }]);
    expect(await p.getIssueResponses('2026-01-01T00:00:00Z', 1)).toEqual([{ createdAt: '2026-05-03T00:00:00Z', firstResponseAt: 'r-2026-05-03T00:00:00Z' }]);
  });
  it('counts active maintainers labelled CONTRIBUTOR as team, for replies and for opened issues', async () => {
    const node = (createdAt: string, author: string, replier: string) => ({
      createdAt, authorAssociation: 'CONTRIBUTOR', author: { login: author, __typename: 'User' },
      comments: { nodes: [{ createdAt: `r-${createdAt}`, authorAssociation: 'CONTRIBUTOR', author: { login: replier, __typename: 'User' } }] },
    });
    const nodes = [node('2026-05-02T00:00:00Z', 'dev', 'user'), node('2026-05-01T00:00:00Z', 'user', 'dev')];
    const p = gh({ 'POST /graphql': gql({ data: { repository: { issues: { nodes } } } }) });
    expect(await p.getIssueResponses('2026-01-01T00:00:00Z', 5)).toEqual([{ createdAt: '2026-05-02T00:00:00Z', firstResponseAt: undefined }, { createdAt: '2026-05-01T00:00:00Z', firstResponseAt: undefined }]);
    expect(await p.getIssueResponses('2026-01-01T00:00:00Z', 5, { excludeTeam: true, maintainers: ['dev'] })).toEqual([{ createdAt: '2026-05-01T00:00:00Z', firstResponseAt: 'r-2026-05-01T00:00:00Z' }]);
  });
  it('lists merged PR authors since a date, newest first, marking bots, from one shared request', async () => {
    const node = (mergedAt: string | null, login: string | null, typename = 'User') => ({ mergedAt, author: login === null ? null : { login, __typename: typename } });
    const nodes = [node('2026-05-01T00:00:00Z', 'alice'), node('2026-05-03T00:00:00Z', 'dependabot', 'Bot'), node('2026-05-02T00:00:00Z', 'renovate-bot'), node('2025-01-01T00:00:00Z', 'old'), node('2026-05-04T00:00:00Z', null), node(null, 'x')];
    const p = gh({ 'POST /graphql': [gql({ data: { repository: { pullRequests: { nodes } } } }), { status: 500 }] });
    expect(await p.listMergedChangeRequestAuthors('2026-01-01T00:00:00Z')).toEqual([
      { mergedAt: '2026-05-04T00:00:00Z', author: undefined, bot: false },
      { mergedAt: '2026-05-03T00:00:00Z', author: 'dependabot', bot: true },
      { mergedAt: '2026-05-02T00:00:00Z', author: 'renovate-bot', bot: true },
      { mergedAt: '2026-05-01T00:00:00Z', author: 'alice', bot: false },
    ]);
    expect((await p.listMergedChangeRequestAuthors('2024-01-01T00:00:00Z')).length).toBe(5);
  });
  it('reads the private vulnerability reporting setting; 403 and 404 count as not enabled', async () => {
    expect(await gh({ 'GET /repos/o/r/private-vulnerability-reporting': { body: { enabled: true } } }).isPrivateVulnerabilityReportingEnabled()).toBe(true);
    expect(await gh({ 'GET /repos/o/r/private-vulnerability-reporting': { body: { enabled: false } } }).isPrivateVulnerabilityReportingEnabled()).toBe(false);
    expect(await gh({ 'GET /repos/o/r/private-vulnerability-reporting': { status: 404 } }).isPrivateVulnerabilityReportingEnabled()).toBe(false);
    expect(await gh({ 'GET /repos/o/r/private-vulnerability-reporting': { status: 403 } }).isPrivateVulnerabilityReportingEnabled()).toBe(false);
    await expect(gh({ 'GET /repos/o/r/private-vulnerability-reporting': { status: 500 } }).isPrivateVulnerabilityReportingEnabled()).rejects.toMatchObject({ status: 500 });
    expect(await gl({}).isPrivateVulnerabilityReportingEnabled()).toBe(false);
  });
  it('finds an owner-wide default file in the .github repository', async () => {
    const p = gh({
      'GET /repos/o/.github/contents/SECURITY.md': { status: 404 },
      'GET /repos/o/.github/contents/.github/SECURITY.md': { body: { type: 'file', name: 'SECURITY.md', size: 9 } },
      'GET /repos/o/.github/contents/.github/EMPTY.md': { body: { type: 'file', name: 'EMPTY.md', size: 0 } },
    });
    expect(await p.hasOwnerDefaultFile('SECURITY.md', true)).toBe(true);
    expect(await p.hasOwnerDefaultFile('EMPTY.md', true)).toBe(false);
    expect(await p.hasOwnerDefaultFile('EMPTY.md', false)).toBe(true);
    expect(await p.hasOwnerDefaultFile('NONE.md', true)).toBe(false);
    await expect(gh({ 'GET /repos/o/.github/contents/X.md': { status: 500 } }).hasOwnerDefaultFile('X.md', true)).rejects.toBeTruthy();
  });
  it('detects CI config and maps run conclusions, dropping PR runs', async () => {
    const p = gh({
      'GET /repos/o/r/actions/workflows': { body: { workflows: [{ state: 'disabled_manually' }, { state: 'active' }] } },
      'GET /repos/o/r/actions/runs': { body: { workflow_runs: [
        { conclusion: 'success', event: 'push', created_at: 'a' }, { conclusion: 'timed_out', event: 'push', created_at: 'b' },
        { conclusion: 'cancelled', event: 'push', created_at: 'c' }, { conclusion: 'failure', event: 'pull_request', created_at: 'd' },
      ] } },
    });
    expect(await p.hasCiConfig()).toBe(true);
    expect((await p.listCiRuns()).map((r) => r.status)).toEqual(['success', 'failed', 'ignored']);
  });
  it('evaluates merged PR checks from check runs and statuses', async () => {
    const pr = (n: number, merged: string | null, draft = false) => ({ number: n, merged_at: merged, draft, head: { sha: `s${n}` } });
    const p = gh({
      'GET /repos/o/r/pulls': { body: [pr(1, '2026-05-01T00:00:00Z'), pr(2, '2026-05-02T00:00:00Z'), pr(3, '2026-05-03T00:00:00Z'), pr(4, null), pr(5, '2026-05-04T00:00:00Z', true), pr(6, '2020-01-01T00:00:00Z')] },
      'GET /repos/o/r/commits/s1/check-runs': { body: { check_runs: [{ status: 'completed', conclusion: 'success' }] } },
      'GET /repos/o/r/commits/s1/status': { body: { statuses: [{ state: 'success' }] } },
      'GET /repos/o/r/commits/s2/check-runs': { body: { check_runs: [{ status: 'completed', conclusion: 'failure' }] } },
      'GET /repos/o/r/commits/s2/status': { body: { statuses: [] } },
      'GET /repos/o/r/commits/s3/check-runs': { body: { check_runs: [] } },
      'GET /repos/o/r/commits/s3/status': { body: { statuses: [] } },
    });
    const res = await p.listMergedChangeRequests('2026-01-01T00:00:00Z', 5);
    expect(res.map((r) => r.checks)).toEqual(['none', 'failed', 'passed']);
    expect((await p.listMergedChangeRequests('2026-01-01T00:00:00Z', 1)).length).toBe(1);
  });
  it('reads alert and security settings', async () => {
    const ok = gh({ 'GET /repos/o/r/vulnerability-alerts': { status: 204 }, 'GET /repos/o/r/code-scanning/analyses': { body: [{ id: 1 }] } });
    expect(await ok.isDependencyAlertsEnabled()).toBe(true);
    expect(await ok.isSecretScanningEnabled()).toBe(true);
    expect(await ok.hasCodeScanning()).toBe(true);
    const off = gh({ 'GET /repos/o/r/vulnerability-alerts': { status: 404 }, 'GET /repos/o/r/code-scanning/analyses': { status: 403 } });
    expect(await off.isDependencyAlertsEnabled()).toBe(false);
    expect(await off.hasCodeScanning()).toBe(false);
    const denied = gh({ 'GET /repos/o/r/vulnerability-alerts': { status: 403 }, 'GET /repos/o/r': { body: { default_branch: 'main' } } });
    await expect(denied.isDependencyAlertsEnabled()).rejects.toMatchObject({ status: 403 });
    await expect(denied.isSecretScanningEnabled()).rejects.toMatchObject({ status: 403 });
  });
  it('reads file text and Dependabot alert counts', async () => {
    const p = gh({
      'GET /repos/o/r/contents/a.yml': { body: { content: Buffer.from('hi').toString('base64') } },
      'GET /repos/o/r/dependabot/alerts': { body: [{ security_vulnerability: { severity: 'critical' } }, { security_advisory: { severity: 'high' } }, { security_vulnerability: { severity: 'high' } }] },
    });
    expect(await p.getFileText('a.yml')).toBe('hi');
    expect(await p.getFileText('missing')).toBeNull();
    expect(await p.getAlertCounts()).toEqual({ critical: 1, high: 2 });
    expect(await gh({ 'GET /repos/o/r/dependabot/alerts': { status: 403 } }).getAlertCounts()).toBeNull();
  });
  it('uses GraphQL for boards, maintainers and issue responses', async () => {
    const p = gh({
      'POST /graphql': [
        gql({ data: { repository: { projectsV2: { nodes: [{ closed: false }, { closed: true }] } } } }),
        gql({ data: { repository: { projectsV2: { nodes: [{ closed: false }, { closed: true }] } } } }),
        gql({ data: { repository: {
          pullRequests: { nodes: [
            { mergedAt: '2026-05-01T00:00:00Z', mergedBy: { login: 'alice', __typename: 'User' } },
            { mergedAt: '2026-05-02T00:00:00Z', mergedBy: { login: 'bot', __typename: 'Bot' } },
            { mergedAt: '2020-01-01T00:00:00Z', mergedBy: { login: 'old', __typename: 'User' } },
          ] },
          defaultBranchRef: { target: { history: { nodes: [{ committer: { user: { login: 'bob' } } }, { committer: { user: { login: 'web-flow' } } }, { committer: { user: null } }] } } },
        } } }),
        gql({ data: { repository: { issues: { nodes: [
          { createdAt: '2026-05-01T00:00:00Z', author: { login: 'u' }, comments: { nodes: [
            { createdAt: 'c0', authorAssociation: 'NONE', author: { login: 'x', __typename: 'User' } },
            { createdAt: 'c1', authorAssociation: 'MEMBER', author: { login: 'm', __typename: 'User' } },
          ] } },
          { createdAt: '2020-01-01T00:00:00Z', author: { login: 'u' }, comments: { nodes: [] } },
        ] } } } }),
        gql({ errors: [{ message: 'denied' }] }),
      ],
    });
    expect(await p.countBoards(false)).toBe(1);
    expect(await p.countBoards(true)).toBe(2);
    expect((await p.getActiveMaintainers('2026-01-01T00:00:00Z', true)).sort()).toEqual(['alice', 'bob']);
    expect(await p.getIssueResponses('2026-01-01T00:00:00Z', 20)).toEqual([{ createdAt: '2026-05-01T00:00:00Z', firstResponseAt: 'c1' }]);
    await expect(p.countBoards(true)).rejects.toMatchObject({ status: 403 });
  });
  describe('active maintainers beyond the first page', () => {
    const SINCE = '2026-01-01T00:00:00Z';
    const pr = (login: string, at = '2026-05-01T00:00:00Z', updatedAt = at) => ({ updatedAt, mergedAt: at, mergedBy: { login, __typename: 'User' } });
    const page = (nodes: unknown[], hasNextPage: boolean) => ({ pageInfo: { hasNextPage, endCursor: hasNextPage ? 'next' : null }, nodes });
    const answer = (prs: unknown, commits?: unknown) => gql({ data: { repository: { ...(prs ? { pullRequests: prs } : {}), ...(commits ? { defaultBranchRef: { target: { history: commits } } } : {}) } } });

    it('reads on until enough people are found', async () => {
      const p = gh({ 'POST /graphql': [answer(page([pr('alice')], true), page([], false)), answer(page([pr('bob')], true)), { status: 500 }] });
      expect(await p.getActiveMaintainers(SINCE, true, 2)).toEqual(['alice', 'bob']);
    });
    it('also reads on in the commits', async () => {
      const commit = (login: string) => ({ committer: { user: { login } } });
      const p = gh({ 'POST /graphql': [answer(page([pr('alice')], false), page([commit('web-flow')], true)), answer(undefined, page([commit('carol')], false)), { status: 500 }] });
      expect(await p.getActiveMaintainers(SINCE, true, 2)).toEqual(['alice', 'carol']);
    });
    it('stops once the pull requests are older than the window', async () => {
      const p = gh({ 'POST /graphql': [answer(page([pr('alice'), pr('old', '2025-12-01T00:00:00Z')], true), page([], false)), { status: 500 }] });
      expect(await p.getActiveMaintainers(SINCE, true, 2)).toEqual(['alice']);
    });
    it('reads only one page if no number is asked for', async () => {
      const p = gh({ 'POST /graphql': [answer(page([pr('alice')], true), page([], true)), { status: 500 }] });
      expect(await p.getActiveMaintainers(SINCE, true)).toEqual(['alice']);
    });
    it('is not determinable if the page limit is reached first', async () => {
      const p = gh({ 'POST /graphql': answer(page([pr('alice')], true), page([], false)) });
      await expect(p.getActiveMaintainers(SINCE, true, 2)).rejects.toBeInstanceOf(NotDeterminableError);
    });
  });
  it('counts issues via the Search API with an incomplete-results retry', async () => {
    const p = gh({
      'GET /search/issues?q=repo%3Ao%2Fr%20is%3Aissue%20created%3A%3C2024-12-01%20updated%3A%3E%3D2025-12-01': [{ body: { incomplete_results: true, total_count: 1 } }, { body: { total_count: 4 } }],
      'GET /search/issues?q=repo%3Ao%2Fr%20is%3Aissue%20is%3Aopen': { body: { total_count: 2 } },
    });
    expect(await p.countOldIssues('2024-12-01T00:00:00Z', '2025-12-01T00:00:00Z')).toEqual({ handled: 4, unhandled: 2 });
    const flaky = gh({ 'GET /search/issues': { body: { incomplete_results: true } } });
    await expect(flaky.countOldIssues('2024-12-01T00:00:00Z', '2025-12-01T00:00:00Z')).rejects.toMatchObject({ status: 503 });
    const closure = gh({ 'GET /search/issues?q=repo%3Ao%2Fr%20is%3Aissue%20created%3A%3E%3D2025-06-01%20is%3Aclosed': { body: { total_count: 3 } }, 'GET /search/issues': { body: { total_count: 5 } } });
    expect(await closure.countIssueClosure('2025-06-01T00:00:00Z')).toEqual({ total: 5, closed: 3 });
  });
  it('reads the latest commit date, skipping bots on request', async () => {
    const commits = [{ author: { type: 'Bot' }, commit: { committer: { date: 'bot-date' } } }, { author: { type: 'User' }, commit: { committer: { date: 'human-date' } } }];
    const p = gh({ 'GET /repos/o/r/commits': { body: commits } });
    expect(await p.getLastCommitDate(false)).toBe('bot-date');
    expect(await p.getLastCommitDate(true)).toBe('human-date');
  });
});

describe('GitLabProvider (rules 20-39)', () => {
  it('reads CI config (default path and ci_config_path) and text', async () => {
    const p = gl({ [`${G}/repository/files/.gitlab-ci.yml/raw`.replace('.gitlab', '%2Egitlab')]: { body: 'x' } });
    // encodeURIComponent keeps "." and "-" unescaped
    const q = gl({ [`${G}/repository/files/.gitlab-ci.yml/raw`]: { body: 'include: Jobs/SAST.gitlab-ci.yml' } });
    expect(await q.hasCiConfig()).toBe(true);
    expect(await q.hasCodeScanning()).toBe(true);
    expect(await q.isDependencyAlertsEnabled()).toBe(false);
    expect(await q.isSecretScanningEnabled()).toBe(false);
    expect(await p.getFileText('nope')).toBeNull();
    expect(await gl({}).hasCiConfig()).toBe(false);
    const custom = new GitLabProvider('g', 'p', gitlabClient('t', 'https://gitlab.com', { fetch: fakeFetch({ 'GET /api/v4/projects/g%2Fp?': { body: { default_branch: 'main', ci_config_path: 'ci/main.yml' } }, [`${G}/repository/files/ci%2Fmain.yml/raw`]: { body: 'a' } }) }));
    expect(await custom.hasCiConfig()).toBe(true);
    const remote = new GitLabProvider('g', 'p', gitlabClient('t', 'https://gitlab.com', { fetch: fakeFetch({ 'GET /api/v4/projects/g%2Fp?': { body: { default_branch: 'main', ci_config_path: 'f@other/proj' } }, [`${G}/repository/files/.gitlab-ci.yml/raw`]: { body: 'a' } }) }));
    expect(await remote.hasCiConfig()).toBe(true);
  });
  it('maps pipelines, skipping MR pipelines', async () => {
    const p = gl({ [`${G}/pipelines`]: { body: [
      { status: 'success', source: 'push', created_at: 'a' }, { status: 'failed', source: 'push', created_at: 'b' }, { status: 'canceled', source: 'push', created_at: 'c' },
      { status: 'running', source: 'push', created_at: 'd' }, { status: 'failed', source: 'merge_request_event', created_at: 'e' },
    ] } });
    expect((await p.listCiRuns()).map((r) => r.status)).toEqual(['success', 'failed', 'ignored', 'running']);
  });
  it('evaluates merged MRs by their latest pipeline', async () => {
    const mr = (iid: number, merged: string | null, draft = false) => ({ iid, merged_at: merged, draft });
    const p = gl({
      [`${G}/merge_requests?`]: { body: [mr(1, '2026-05-01T00:00:00Z'), mr(2, '2026-05-02T00:00:00Z'), mr(3, '2026-05-03T00:00:00Z'), mr(4, '2026-05-04T00:00:00Z'), mr(5, null), mr(6, '2026-05-05T00:00:00Z', true)] },
      [`${G}/merge_requests/1/pipelines`]: { body: [{ status: 'success' }] },
      [`${G}/merge_requests/2/pipelines`]: { body: [{ status: 'failed' }] },
      [`${G}/merge_requests/3/pipelines`]: { body: [{ status: 'skipped' }] },
      [`${G}/merge_requests/4/pipelines`]: { body: [] },
    });
    expect((await p.listMergedChangeRequests('2026-01-01T00:00:00Z', 10)).map((r) => r.checks)).toEqual(['none', 'none', 'failed', 'passed']);
  });
  it('lists merged MR authors since a date, marking bots', async () => {
    const mr = (merged: string | null, username?: string) => ({ merged_at: merged, author: username ? { username } : undefined });
    const p = gl({ [`${G}/merge_requests?state=merged`]: { body: [mr('2026-05-01T00:00:00Z', 'alice'), mr('2026-05-02T00:00:00Z', 'renovate-bot'), mr('2025-01-01T00:00:00Z', 'old'), mr(null, 'x'), mr('2026-05-03T00:00:00Z')] } });
    expect(await p.listMergedChangeRequestAuthors('2026-01-01T00:00:00Z')).toEqual([
      { mergedAt: '2026-05-03T00:00:00Z', author: undefined, bot: false },
      { mergedAt: '2026-05-02T00:00:00Z', author: 'renovate-bot', bot: true },
      { mergedAt: '2026-05-01T00:00:00Z', author: 'alice', bot: false },
    ]);
  });
  it('counts boards, old issues and closure', async () => {
    const counts = (all: number, opened: number, closed: number) => ({ body: { statistics: { counts: { all, opened, closed } } } });
    const p = gl({
      [`${G}/boards`]: { body: [{}, {}] },
      [`${G}/issues_statistics?created_before=2024-12-01T00%3A00%3A00Z&updated_after`]: counts(4, 1, 3),
      [`${G}/issues_statistics?created_before=2024-12-01T00%3A00%3A00Z&updated_before`]: counts(9, 2, 7),
      [`${G}/issues_statistics?created_after`]: counts(10, 3, 7),
    });
    expect(await p.countBoards()).toBe(2);
    expect(await p.countOldIssues('2024-12-01T00:00:00Z', '2025-12-01T00:00:00Z')).toEqual({ handled: 4, unhandled: 2 });
    expect(await p.countIssueClosure('2025-06-01T00:00:00Z')).toEqual({ total: 10, closed: 7 });
  });
  it('reads GraphQL alert counts and handles missing tiers', async () => {
    const ok = gl({ 'POST /api/graphql': gql({ data: { project: { vulnerabilitySeveritiesCount: { critical: 1, high: 2 } } } }) });
    expect(await ok.getAlertCounts()).toEqual({ critical: 1, high: 2 });
    expect(await gl({ 'POST /api/graphql': gql({ data: { project: { vulnerabilitySeveritiesCount: null } } }) }).getAlertCounts()).toBeNull();
    expect(await gl({ 'POST /api/graphql': { status: 403 } }).getAlertCounts()).toBeNull();
    await expect(gl({ 'POST /api/graphql': { status: 500 } }).getAlertCounts()).rejects.toMatchObject({ status: 500 });
  });
  it('collects active maintainers from MRs and commits', async () => {
    const p = gl({
      [`${G}/merge_requests`]: { body: [{ merged_at: '2026-05-01T00:00:00Z', merge_user: { username: 'alice' } }, { merged_at: '2026-05-01T00:00:00Z', merged_by: { username: 'renovate-bot' } }, { merged_at: '2020-01-01T00:00:00Z', merge_user: { username: 'old' } }] },
      [`${G}/repository/commits`]: { body: [{ committer_name: 'Bob', committer_email: 'bob@x' }, { committer_name: 'dependabot', committer_email: 'd@x' }] },
    });
    expect((await p.getActiveMaintainers('2026-01-01T00:00:00Z', true)).sort()).toEqual(['alice', 'bob@x']);
  });
  it('finds the first maintainer response, needing readable members', async () => {
    const routes = {
      [`${G}/issues?created_after`]: { body: [{ iid: 1, created_at: 'i1', author: { id: 1 } }, { iid: 2, created_at: 'i2', author: { id: 1 } }] },
      [`${G}/members/all`]: { body: [{ id: 5, access_level: 40 }, { id: 6, access_level: 20 }] },
      [`${G}/issues/1/notes`]: { body: [{ author: { id: 6 }, created_at: 'n0' }, { author: { id: 5 }, system: true, created_at: 'n1' }, { author: { id: 5 }, created_at: 'n2' }] },
      [`${G}/issues/2/notes`]: { body: [{ author: { id: 1 }, created_at: 'n3' }] },
    };
    expect(await gl(routes).getIssueResponses('2026-01-01T00:00:00Z', 20)).toEqual([{ createdAt: 'i1', firstResponseAt: 'n2' }, { createdAt: 'i2', firstResponseAt: undefined }]);
    await expect(gl({ ...routes, [`${G}/members/all`]: { status: 403 } }).getIssueResponses('s', 20)).rejects.toMatchObject({ status: 403 });
    await expect(gl({ ...routes, [`${G}/members/all`]: { status: 500 } }).getIssueResponses('s', 20)).rejects.toMatchObject({ status: 500 });
  });
  it('skips issues opened by members or bots before the limit when asked', async () => {
    const routes = {
      [`${G}/issues?created_after`]: { body: [
        { iid: 1, created_at: 'i1', author: { id: 5, username: 'lead' } },
        { iid: 2, created_at: 'i2', author: { id: 7, username: 'renovate-bot' } },
        { iid: 3, created_at: 'i3', author: { id: 1, username: 'user' } },
      ] },
      [`${G}/members/all`]: { body: [{ id: 5, access_level: 40 }] },
      [`${G}/issues/3/notes`]: { body: [{ author: { id: 5 }, created_at: 'n1' }] },
    };
    expect(await gl(routes).getIssueResponses('2026-01-01T00:00:00Z', 1, { excludeTeam: true })).toEqual([{ createdAt: 'i3', firstResponseAt: 'n1' }]);
  });
  it('reads no owner-wide default files', async () => {
    expect(await gl({}).hasOwnerDefaultFile()).toBe(false);
  });
  it('reads the latest commit date, skipping bots', async () => {
    const p = gl({ [`${G}/repository/commits`]: { body: [{ author_name: 'renovate-bot', committed_date: 'bot' }, { author_name: 'Ann', committed_date: 'human' }] } });
    expect(await p.getLastCommitDate(false)).toBe('bot');
    expect(await p.getLastCommitDate(true)).toBe('human');
  });
});

describe('Octokit client', () => {
  it('maps API errors to HttpError and sends the token', async () => {
    let auth = '';
    const f = (async (_u: string, init?: RequestInit) => {
      auth = String((init?.headers as Record<string, string>).authorization);
      return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    const api = githubClient('secret-token', 'https://github.com', { throttle: false, fetch: f });
    await expect(api.get('/repos/o/r')).rejects.toMatchObject({ name: 'HttpError', status: 404 });
    await expect(api.getAll('/repos/o/r/branches')).rejects.toMatchObject({ status: 404 });
    expect(auth).toBe('token secret-token');
  });
  it('follows pagination and stops at maxPages', async () => {
    const f = (async (u: string) => {
      const page = Number(new URL(String(u)).searchParams.get('page') ?? '1');
      return new Response(JSON.stringify([page]), {
        headers: { 'content-type': 'application/json', link: `<https://api.github.com/x?page=${page + 1}&per_page=100>; rel="next"` },
      });
    }) as unknown as typeof fetch;
    const api = githubClient(undefined, 'https://github.com', { throttle: false, fetch: f });
    expect(await api.getAll('/x', {}, 3)).toEqual([1, 2, 3]);
  });
  it('turns GraphQL failures into HttpError', async () => {
    const f = (async () => new Response(JSON.stringify({ data: null, errors: [{ type: 'INSUFFICIENT_SCOPES', message: 'Your token has not been granted the required scopes' }] }), { headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    await expect(githubClient('t', 'https://github.com', { throttle: false, fetch: f }).graphql('query{viewer{login}}', {})).rejects.toMatchObject({ status: 403 });
    const down = (async () => new Response('x', { status: 502 })) as unknown as typeof fetch;
    await expect(githubClient('t', 'https://github.com', { throttle: false, fetch: down }).graphql('query{viewer{login}}', {})).rejects.toMatchObject({ status: 502 });
  });
});

describe('GitLab active maintainers: one person, one count', () => {
  const maintainers = async (merges: object[], commits: object[], excludeBots = true) => {
    const fetch: typeof globalThis.fetch = async (input) => {
      const url = String(input);
      return new Response(JSON.stringify(url.includes('/merge_requests') ? merges : url.includes('/repository/commits') ? commits : { default_branch: 'main' }));
    };
    const provider = new GitLabProvider('o', 'r', gitlabClient(undefined, 'https://gitlab.com', { fetch }));
    return (await provider.getActiveMaintainers('2026-01-01T00:00:00Z', excludeBots)).sort();
  };
  const merge = (username: string, name?: string) => ({ merged_at: '2026-05-01T00:00:00Z', merge_user: { username, name } });
  const commit = (committer_name?: string, committer_email?: string) => ({ committer_name, committer_email });

  it('recognizes who merged and committed by user name, display name or e-mail', async () => {
    expect(await maintainers([merge('ann')], [commit('Ann', 'ann@example.org')])).toEqual(['ann']);
    expect(await maintainers([merge('asmith', 'Ann Smith')], [commit('Ann Smith', 'private@example.org')])).toEqual(['asmith']);
    expect(await maintainers([merge('asmith')], [commit('Dr. Smith', 'ASmith@example.org')])).toEqual(['asmith']);
  });
  it('joins committers with the same name or e-mail', async () => {
    expect(await maintainers([], [commit('Bo', 'bo@work'), commit('Bo', 'bo@home'), commit('Bo B.', 'bo@home')])).toEqual(['bo@work']);
    expect(await maintainers([merge('x', 'Bo Home')], [commit('Bo', 'bo@work'), commit('Bo Home', 'b@home'), commit('Bo', 'b@home')])).toEqual(['x']);
  });
  it('keeps different people apart', async () => {
    expect(await maintainers([merge('ann'), merge('ann'), merge('ben')], [commit('Cleo', 'cleo@example.org')])).toEqual(['ann', 'ben', 'cleo@example.org']);
    // The same local part at different domains is not enough for two committers.
    expect(await maintainers([], [commit('John Doe', 'john@a.example'), commit('John Roe', 'john@b.example')])).toHaveLength(2);
    // Two accounts with the same display name stay two people.
    expect(await maintainers([merge('j1', 'J'), merge('j2', 'J')], [commit('J', 'j@x')])).toEqual(['j1', 'j2']);
  });
  it('counts a committer with only a name or only an e-mail and skips empty entries and bots', async () => {
    expect(await maintainers([], [commit('Only Name'), commit(undefined, 'only@mail'), commit(), commit('renovate-bot', 'r@x')])).toEqual(['Only Name', 'only@mail']);
  });
});
