// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError, NotDeterminableError } from '../core/errors';
import { publicUrl } from '../core/hosts';
import { createMemo } from './memo';
import { createGitHubApi } from './octokit';
import { withTimeout } from './timeout';
import type { GitHubApi, GitHubApiOptions } from './octokit';
import { MAX_RELEASE_PAGES } from './types';
import type {
  Branch, BranchProtection, CiRun, CommunityHealth, Contributor, IssueResponse, IssueResponseOptions, MergedChangeRequest, MergedChangeRequestAuthor, ProjectInfo, Release, RepoEntry, RepoProvider,
} from './types';

type Json = Record<string, unknown>;
const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
/** Bot accounts by name: GitHub apps end in `[bot]`; renovate and dependabot also run under plain accounts. */
const BOT = /\[bot\]$|^renovate|^dependabot/i;
/** `authorAssociation` values of people who maintain the repository. */
const TEAM = ['OWNER', 'MEMBER', 'COLLABORATOR'];

/** Most pages (of 100) read to find active maintainers. */
const MAINTAINER_PAGES = 30;

/**
 * GitHub implementation of {@link RepoProvider} on top of the REST API v3
 * (github.com and GitHub Enterprise Server).
 */
export class GitHubProvider implements RepoProvider {
  readonly platform = 'github' as const;
  /** Requests that several rules share are sent once per repository and run. */
  private readonly once = createMemo();
  private readonly repoPath: string;
  private readonly host: string;
  private readonly webUrl: string;

  /**
   * @param owner repository owner
   * @param repo repository name
   * @param http client from {@link githubClient}
   * @param baseUrl web URL of the instance, default `https://github.com`
   * @param webFetch fetch for requests outside the REST API (wiki content); sends no token
   */
  constructor(
    private readonly owner: string,
    private readonly repo: string,
    private readonly http: GitHubApi,
    baseUrl = publicUrl('github'),
    private readonly webFetch: typeof fetch = withTimeout(fetch),
  ) {
    this.repoPath = `/repos/${owner}/${repo}`;
    this.host = new URL(baseUrl).host;
    this.webUrl = baseUrl.replace(/\/+$/, '');
  }

  getProject(): Promise<ProjectInfo> {
    return this.once('project', () => this.loadProject());
  }

  private loadProject(): Promise<ProjectInfo> {
    return this.http.get<Json>(this.repoPath).then(({ data }) => {
      const owner = (data.owner ?? {}) as Json;
      const license = data.license as Json | null | undefined;
      const perms = (data.permissions ?? {}) as Json;
      const spdx = str(license?.spdx_id);
      return {
        host: this.host,
        defaultBranch: str(data.default_branch) ?? 'main',
        forks: num(data.forks),
        stars: num(data.stargazers_count),
        watchers: num(data.subscribers_count),
        archived: data.archived === true,
        disabled: data.disabled === true,
        isPublic: data.private === false,
        isFork: data.fork === true,
        createdAt: str(data.created_at),
        pushedAt: str(data.pushed_at),
        lastProjectActivity: str(data.updated_at),
        license: spdx && spdx !== 'NOASSERTION' ? spdx : undefined,
        wikiEnabled: data.has_wiki === true,
        secretScanning: secretStatus(data.security_and_analysis),
        issuesEnabled: data.has_issues !== false,
        homepage: (data.homepage as string | null | undefined) ?? null,
        description: (data.description as string | null | undefined) ?? null,
        ownerLogin: str(owner.login) ?? this.owner,
        ownerIsOrg: owner.type === 'Organization',
        topNamespace: this.owner,
        isAdmin: perms.admin === true,
      };
    });
  }

  listBranches(): Promise<Branch[]> {
    return this.once('branches', () => this.loadBranches());
  }

  private async loadBranches(): Promise<Branch[]> {
    const items = await this.http.getAll<Json>(`${this.repoPath}/branches`);
    return items.map((b) => ({ name: String(b.name), protected: b.protected === true }));
  }

  listContributors(): Promise<Contributor[]> {
    return this.once('contributors', async () => {
      const items = await this.http.getAll<Json>(`${this.repoPath}/contributors`);
      return items.map((c) => ({ name: String(c.login), isBot: c.type === 'Bot', contributions: num(c.contributions) ?? 0 }));
    });
  }

  async countIssuesSince(sinceIso: string, includePullRequests = false): Promise<{ open: number; total: number }> {
    const q = `repo:${this.owner}/${this.repo}${includePullRequests ? '' : ' is:issue'} updated:>=${sinceIso.slice(0, 10)}`;
    try {
      const [total, open] = await Promise.all([this.searchCount(q), this.searchCount(`${q} is:open`)]);
      return { open, total };
    } catch (e) {
      if (e instanceof HttpError && e.status === 410) return { open: 0, total: 0 }; // issues disabled for the repo
      throw e;
    }
  }

  async getFile(path: string): Promise<RepoEntry | null> {
    try {
      const { data } = await this.http.get<Json | Json[]>(`${this.repoPath}/contents/${encodePath(path)}`);
      if (Array.isArray(data) || data.type !== 'file') return null;
      return { name: String(data.name), path, type: 'file', size: num(data.size) ?? 0 };
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }

  async listDir(path: string): Promise<RepoEntry[]> {
    try {
      const { data } = await this.http.get<Json[] | Json>(`${this.repoPath}/contents/${encodePath(path)}`);
      if (!Array.isArray(data)) return [];
      return data.map((d) => ({ name: String(d.name), path: String(d.path), type: d.type === 'dir' ? 'dir' : 'file', size: num(d.size) ?? 0 }));
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return [];
      throw e;
    }
  }

  /** Cached, because rule11 and rule40 both read the README. */
  getReadmeText(): Promise<string | null> {
    return this.once('readme', () => this.loadReadmeText());
  }

  private async loadReadmeText(): Promise<string | null> {
    try {
      const { data } = await this.http.get<Json>(`${this.repoPath}/readme`);
      const content = str(data.content);
      if (content === undefined) return null;
      return Buffer.from(content, 'base64').toString('utf8');
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }

  async listReleases(): Promise<Release[]> {
    return (await this.loadReleases()).releases;
  }

  async releasesCapped(): Promise<boolean> {
    return (await this.loadReleases()).capped;
  }

  /** Both answers come from one cached read. */
  private loadReleases(): Promise<{ releases: Release[]; capped: boolean }> {
    return this.once('releases', () => this.readReleases());
  }

  private async readReleases(): Promise<{ releases: Release[]; capped: boolean }> {
    const items = await this.http.getAll<Json>(`${this.repoPath}/releases`, {}, MAX_RELEASE_PAGES);
    const releases = items
      .filter((r) => r.draft !== true)
      .map((r) => ({ name: String(r.name ?? r.tag_name), prerelease: r.prerelease === true, publishedAt: str(r.published_at), hasNotes: (str(r.body) ?? '').trim() !== '' }));
    return { releases, capped: items.length >= MAX_RELEASE_PAGES * 100 };
  }

  getCommunityHealth(): Promise<CommunityHealth> {
    return this.once('community', () => this.loadCommunityHealth());
  }

  private async loadCommunityHealth(): Promise<CommunityHealth> {
    const { data } = await this.http.get<Json>(`${this.repoPath}/community/profile`);
    const f = (data.files ?? {}) as Json;
    const has = (k: string): boolean => f[k] !== null && f[k] !== undefined;
    return {
      healthPercentage: num(data.health_percentage),
      files: {
        description: typeof data.description === 'string' && data.description.trim() !== '',
        readme: has('readme'),
        license: has('license'),
        contributing: has('contributing'),
        code_of_conduct: has('code_of_conduct'),
        issue_template: has('issue_template'),
        pull_request_template: has('pull_request_template'),
      },
    };
  }

  async getDefaultBranchProtection(): Promise<BranchProtection> {
    const project = await this.getProject();
    const branch = encodeURIComponent(project.defaultBranch);
    const { data } = await this.http.get<Json>(`${this.repoPath}/branches/${branch}`);
    const result: BranchProtection = { protected: data.protected === true };
    if (!result.protected) {
      const rules = await this.http.get<unknown[]>(`${this.repoPath}/rules/branches/${branch}`).catch((e: unknown) => {
        if (e instanceof HttpError && [403, 404].includes(e.status)) return null;
        throw e;
      });
      result.rulesetProtected = Array.isArray(rules?.data) && rules.data.length > 0;
      return result;
    }
    try {
      const { data: p } = await this.http.get<Json>(`${this.repoPath}/branches/${branch}/protection`);
      const reviews = p.required_pull_request_reviews as Json | undefined;
      result.requiredApprovals = num(reviews?.required_approving_review_count) ?? 0;
      result.allowForcePushes = (p.allow_force_pushes as Json | undefined)?.enabled === true;
      result.allowDeletions = (p.allow_deletions as Json | undefined)?.enabled === true;
    } catch (e) {
      // 401/403/404 on the protection endpoint: details need admin rights, leave them undefined.
      if (!(e instanceof HttpError) || ![401, 403, 404].includes(e.status)) throw e;
    }
    return result;
  }

  async getLastCodeActivity(): Promise<string | undefined> {
    return (await this.getProject()).pushedAt;
  }

  getPagesUrl(): Promise<{ url: string; ready: boolean } | null> {
    return this.once('pages', () => this.loadPagesUrl());
  }

  private async loadPagesUrl(): Promise<{ url: string; ready: boolean } | null> {
    try {
      const { data } = await this.http.get<Json>(`${this.repoPath}/pages`);
      const url = str(data.html_url);
      // Sites deployed by a GitHub Actions workflow often report `status: null`, so only an explicit error counts as
      // "not ready"; the HTTP request of the rule decides whether the site is reachable.
      return url ? { url, ready: data.status !== 'errored' } : null;
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }

  /**
   * Looks for an owner-wide default file in the owner's `.github` repository (root, `.github/`, `docs/`), as GitHub does
   * for community health files. Asked once per file and run.
   * @param filename exact file name
   * @param requireNonEmpty the file must not be empty
   */
  hasOwnerDefaultFile(filename: string, requireNonEmpty: boolean): Promise<boolean> {
    return this.once(`ownerDefault:${filename}:${requireNonEmpty}`, async () => {
      for (const dir of ['', '.github', 'docs']) {
        const path = dir ? `${dir}/${filename}` : filename;
        try {
          const { data } = await this.http.get<Json | Json[]>(`/repos/${this.owner}/.github/contents/${encodePath(path)}`);
          if (!Array.isArray(data) && data.type === 'file' && data.name === filename && (!requireNonEmpty || (num(data.size) ?? 0) > 0)) return true;
        } catch (e) {
          if (!(e instanceof HttpError && e.status === 404)) throw e;
        }
      }
      return false;
    });
  }

  /**
   * Tells whether the wiki has at least one page. The REST API cannot tell, so this asks the wiki's git repository
   * over git smart HTTP (the request `git ls-remote` sends), without a token: GitHub creates that repository with
   * the first page. 200 = pages exist, 401/403/404 = no pages.
   * @throws NotDeterminableError for a private repository (its wiki cannot be read without a token) or another status
   */
  hasWikiPages(): Promise<boolean> {
    return this.once('wikiPages', () => this.loadWikiPages());
  }

  private async loadWikiPages(): Promise<boolean> {
    const project = await this.getProject();
    if (!project.wikiEnabled) return false;
    const url = `${this.webUrl}/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}.wiki.git/info/refs?service=git-upload-pack`;
    const res = await this.webFetch(url, { redirect: 'manual' });
    if (res.status === 200) return true;
    if ([401, 403, 404].includes(res.status)) {
      if (!project.isPublic) throw new NotDeterminableError('Wiki pages of a private repository cannot be read');
      return false;
    }
    throw new NotDeterminableError(`Wiki pages not determinable (HTTP ${res.status})`);
  }
  async hasCiConfig(): Promise<boolean> {
    const { data } = await this.http.get<Json>(`${this.repoPath}/actions/workflows`);
    const workflows = (data.workflows ?? []) as Json[];
    return workflows.some((w) => w.state === 'active');
  }

  async listCiRuns(): Promise<CiRun[]> {
    const branch = (await this.getProject()).defaultBranch;
    const { data } = await this.http.get<Json>(`${this.repoPath}/actions/runs`, { branch, status: 'completed', per_page: 100 });
    const runs = ((data.workflow_runs ?? []) as Json[]).filter((r) => r.event !== 'pull_request');
    return runs.map((r) => ({ status: ciStatus(str(r.conclusion)), createdAt: String(r.created_at) }));
  }

  async listMergedChangeRequests(sinceIso: string, limit: number): Promise<MergedChangeRequest[]> {
    const { data } = await this.http.get<Json[]>(`${this.repoPath}/pulls`, { state: 'closed', sort: 'updated', direction: 'desc', per_page: 100 });
    const merged = data
      .filter((pr) => typeof pr.merged_at === 'string' && pr.draft !== true && String(pr.merged_at) >= sinceIso)
      .sort((a, b) => String(b.merged_at).localeCompare(String(a.merged_at)))
      .slice(0, limit);
    const out: MergedChangeRequest[] = [];
    for (const pr of merged) {
      const sha = String((pr.head as Json).sha);
      const [runs, status] = await Promise.all([
        this.http.get<Json>(`${this.repoPath}/commits/${sha}/check-runs`),
        this.http.get<Json>(`${this.repoPath}/commits/${sha}/status`),
      ]);
      const checkRuns = (runs.data.check_runs ?? []) as Json[];
      const statuses = (status.data.statuses ?? []) as Json[];
      const results = [
        ...checkRuns.map((c) => c.status === 'completed' && ['success', 'neutral', 'skipped'].includes(String(c.conclusion))),
        ...statuses.map((c) => c.state === 'success'),
      ];
      out.push({ mergedAt: String(pr.merged_at), checks: results.length === 0 ? 'none' : results.every(Boolean) ? 'passed' : 'failed' });
    }
    return out;
  }

  async listMergedChangeRequestAuthors(sinceIso: string): Promise<MergedChangeRequestAuthor[]> {
    const all = await this.once('mergedAuthors', async () => {
      const d = await this.graphql<{ repository: { pullRequests: { nodes: { mergedAt: string | null; author: { login: string; __typename: string } | null }[] } } }>(
        'query($o:String!,$n:String!){repository(owner:$o,name:$n){pullRequests(states:MERGED,first:100,orderBy:{field:UPDATED_AT,direction:DESC}){nodes{mergedAt author{login __typename}}}}}',
        { o: this.owner, n: this.repo },
      );
      return d.repository.pullRequests.nodes
        .filter((pr): pr is typeof pr & { mergedAt: string } => typeof pr.mergedAt === 'string')
        .map((pr) => ({
          mergedAt: pr.mergedAt,
          author: pr.author?.login,
          bot: pr.author?.__typename === 'Bot' || BOT.test(pr.author?.login ?? ''),
        }))
        .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt));
    });
    return all.filter((pr) => pr.mergedAt >= sinceIso);
  }

  /**
   * Reads whether private vulnerability reporting is enabled (`GET /repos/{owner}/{repo}/private-vulnerability-reporting`).
   * @returns `true` if the setting is enabled; `false` if it is disabled, or if GitHub answers 403 or 404 (a server
   * without the feature, such as an older GitHub Enterprise Server, or a token without access to the setting)
   * @throws HttpError for any other failed request
   */
  async isPrivateVulnerabilityReportingEnabled(): Promise<boolean> {
    try {
      const { data } = await this.http.get<Json>(`${this.repoPath}/private-vulnerability-reporting`);
      return data.enabled === true;
    } catch (e) {
      if (e instanceof HttpError && [403, 404].includes(e.status)) return false;
      throw e;
    }
  }

  async isDependencyAlertsEnabled(): Promise<boolean> {
    try {
      await this.http.get(`${this.repoPath}/vulnerability-alerts`);
      return true;
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return false;
      throw e;
    }
  }

  async isSecretScanningEnabled(): Promise<boolean> {
    const status = (await this.getProject()).secretScanning;
    if (status === undefined) throw new HttpError(403, 'security_and_analysis is only visible with admin rights');
    return status;
  }

  async hasCodeScanning(): Promise<boolean> {
    try {
      const { data } = await this.http.get<unknown[]>(`${this.repoPath}/code-scanning/analyses`, { per_page: 1 });
      return Array.isArray(data) && data.length > 0;
    } catch (e) {
      if (e instanceof HttpError && [403, 404].includes(e.status)) return false;
      throw e;
    }
  }

  async getFileText(path: string): Promise<string | null> {
    try {
      const { data } = await this.http.get<Json>(`${this.repoPath}/contents/${encodePath(path)}`);
      const content = str(data.content);
      return content === undefined ? null : Buffer.from(content, 'base64').toString('utf8');
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }

  private graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    return this.http.graphql<T>(query, variables);
  }

  /** `null` entries (probably boards the token cannot see) are not counted. */
  async countBoards(includeClosed: boolean): Promise<number> {
    const d = await this.graphql<{ repository: { projectsV2: { nodes?: ({ closed: boolean } | null)[] } | null } }>(
      'query($o:String!,$n:String!){repository(owner:$o,name:$n){projectsV2(first:20){totalCount nodes{closed public}}}}',
      { o: this.owner, n: this.repo },
    );
    const nodes = d.repository.projectsV2?.nodes;
    if (!nodes) throw new NotDeterminableError('The response has no list of project boards');
    return nodes.filter((n) => n !== null && (includeClosed || !n.closed)).length;
  }

  private async searchCount(q: string): Promise<number> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data } = await this.http.get<Json>('/search/issues', { q, per_page: 1 });
      if (data.incomplete_results !== true) return num(data.total_count) ?? 0;
    }
    throw new HttpError(503, 'Search API returned incomplete results');
  }

  async countOldIssues(olderThanIso: string, activitySinceIso: string): Promise<{ handled: number; unhandled: number }> {
    const day = (iso: string): string => iso.slice(0, 10);
    const base = `repo:${this.owner}/${this.repo} is:issue`;
    try {
      const [handled, unhandled] = await Promise.all([
        this.searchCount(`${base} created:<${day(olderThanIso)} updated:>=${day(activitySinceIso)}`),
        this.searchCount(`${base} is:open created:<${day(olderThanIso)} updated:<${day(activitySinceIso)}`),
      ]);
      return { handled, unhandled };
    } catch (e) {
      if (e instanceof HttpError && e.status === 410) return { handled: 0, unhandled: 0 };
      throw e;
    }
  }

  getAlertCounts(): Promise<{ critical: number; high: number } | null> {
    return this.once('alerts', () => this.loadAlertCounts());
  }

  private async loadAlertCounts(): Promise<{ critical: number; high: number } | null> {
    try {
      const alerts = await this.http.getAll<Json>(`${this.repoPath}/dependabot/alerts`, { state: 'open', severity: 'critical,high' });
      const sev = (a: Json): string => String(((a.security_vulnerability ?? {}) as Json).severity ?? ((a.security_advisory ?? {}) as Json).severity);
      return { critical: alerts.filter((a) => sev(a) === 'critical').length, high: alerts.filter((a) => sev(a) === 'high').length };
    } catch (e) {
      if (e instanceof HttpError && [401, 403, 404].includes(e.status)) return null;
      throw e;
    }
  }

  async getActiveMaintainers(sinceIso: string, excludeBots: boolean, enough?: number): Promise<string[]> {
    interface Page { hasNextPage: boolean; endCursor: string | null }
    const people = new Set<string>();
    const add = (login: string | undefined, bot: boolean): void => {
      if (login && login !== 'web-flow' && !(excludeBots && (bot || /\[bot\]$/.test(login)))) people.add(login);
    };
    let prs: { on: boolean; after: string | null } = { on: true, after: null };
    let commits: { on: boolean; after: string | null } = { on: true, after: null };
    for (let page = 0; prs.on || commits.on; page++) {
      if (page === MAINTAINER_PAGES) throw new NotDeterminableError(`Fewer than ${enough} active maintainers in the newest ${MAINTAINER_PAGES * 100} merged pull requests and commits; older ones were not read`);
      const { repository } = await this.graphql<{
        repository: {
          pullRequests?: { pageInfo?: Page; nodes: { updatedAt?: string; mergedAt: string | null; mergedBy: { login: string; __typename: string } | null }[] };
          defaultBranchRef?: { target: { history: { pageInfo?: Page; nodes: { committer: { user: { login: string } | null } }[] } } } | null;
        };
      }>(
        'query($o:String!,$n:String!,$since:GitTimestamp!,$prs:Boolean!,$prAfter:String,$commits:Boolean!,$commitAfter:String){repository(owner:$o,name:$n){pullRequests(states:MERGED,first:100,after:$prAfter,orderBy:{field:UPDATED_AT,direction:DESC}) @include(if:$prs){pageInfo{hasNextPage endCursor} nodes{updatedAt mergedAt mergedBy{login __typename}}} defaultBranchRef @include(if:$commits){target{... on Commit{history(since:$since,first:100,after:$commitAfter){pageInfo{hasNextPage endCursor} nodes{committer{user{login}}}}}}}}}',
        { o: this.owner, n: this.repo, since: sinceIso, prs: prs.on, prAfter: prs.after, commits: commits.on, commitAfter: commits.after },
      );
      const merged = repository.pullRequests;
      for (const pr of merged?.nodes ?? []) if (pr.mergedAt && pr.mergedAt >= sinceIso) add(pr.mergedBy?.login, pr.mergedBy?.__typename === 'Bot');
      const history = repository.defaultBranchRef?.target.history;
      for (const c of history?.nodes ?? []) add(c.committer.user?.login, false);
      if (enough === undefined || people.size >= enough) break;
      // PRs come by last update, and a PR is never updated before it was merged: once the updates are too old, all merges are.
      const oldest = merged?.nodes.at(-1)?.updatedAt;
      prs = { on: merged?.pageInfo?.hasNextPage === true && oldest !== undefined && oldest >= sinceIso, after: merged?.pageInfo?.endCursor ?? null };
      commits = { on: history?.pageInfo?.hasNextPage === true, after: history?.pageInfo?.endCursor ?? null };
    }
    return [...people];
  }

  async getIssueResponses(sinceIso: string, limit: number, options: IssueResponseOptions = {}): Promise<IssueResponse[]> {
    const maintainers = new Set(options.maintainers ?? []);
    const isTeam = (association: string, login: string | undefined): boolean => TEAM.includes(association) || (login !== undefined && maintainers.has(login));
    const d = await this.graphql<{
      repository: { issues: { nodes: { createdAt: string; authorAssociation: string; author: { login: string; __typename: string } | null; comments: { nodes: { createdAt: string; authorAssociation: string; author: { login: string; __typename: string } | null }[] } }[] } };
    }>(
      'query($o:String!,$n:String!){repository(owner:$o,name:$n){issues(first:50,orderBy:{field:CREATED_AT,direction:DESC}){nodes{createdAt authorAssociation author{login __typename} comments(first:20){nodes{createdAt authorAssociation author{login __typename}}}}}}}',
      { o: this.owner, n: this.repo },
    );
    return d.repository.issues.nodes
      .filter((i) => i.createdAt >= sinceIso)
      .filter((i) => !options.excludeTeam || !(isTeam(i.authorAssociation, i.author?.login) || i.author?.__typename === 'Bot'))
      .slice(0, limit)
      .map((i) => ({
        createdAt: i.createdAt,
        firstResponseAt: i.comments.nodes.find(
          (c) => isTeam(c.authorAssociation, c.author?.login) && c.author?.login !== i.author?.login && c.author?.__typename !== 'Bot',
        )?.createdAt,
      }));
  }

  async countIssueClosure(sinceIso: string): Promise<{ total: number; closed: number }> {
    const q = `repo:${this.owner}/${this.repo} is:issue created:>=${sinceIso.slice(0, 10)}`;
    const [total, closed] = await Promise.all([this.searchCount(q), this.searchCount(`${q} is:closed`)]);
    return { total, closed };
  }

  async getLastCommitDate(excludeBots: boolean): Promise<string | undefined> {
    const sha = (await this.getProject()).defaultBranch;
    const { data } = await this.http.get<Json[]>(`${this.repoPath}/commits`, { sha, per_page: excludeBots ? 30 : 1 });
    const commit = data.find((c) => !(excludeBots && (c.author as Json | null)?.type === 'Bot'));
    return str(((commit?.commit as Json | undefined)?.committer as Json | undefined)?.date);
  }
}

/** Maps a GitHub run conclusion to a normalized status. */
function ciStatus(conclusion: string | undefined): CiRun['status'] {
  if (conclusion === 'success') return 'success';
  if (conclusion && ['failure', 'timed_out', 'action_required', 'startup_failure'].includes(conclusion)) return 'failed';
  return 'ignored';
}

function secretStatus(sa: unknown): boolean | undefined {
  const status = ((sa as Json | undefined)?.secret_scanning as Json | undefined)?.status;
  return typeof status === 'string' ? status === 'enabled' : undefined;
}

/**
 * Encodes a repository path for the contents API, keeping `/` separators.
 * @param path path such as `.github/SUPPORT.md`
 */
export function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

/**
 * Creates the Octokit-based client for GitHub (see docs/GITHUB-TOKEN.md for the token).
 * @param token personal access token (optional, 60 requests/hour without)
 * @param baseUrl web URL of the instance; Enterprise Server uses `{baseUrl}/api/v3`
 * @param opts injectable fetch and throttling limits
 */
export function githubClient(token: string | undefined, baseUrl = publicUrl('github'), opts: GitHubApiOptions = {}): GitHubApi {
  return createGitHubApi(token, baseUrl, opts);
}
