// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError, requireNumber } from '../core/errors';
import { publicUrl } from '../core/hosts';
import { HttpClient } from './http';
import { distinctPeople } from './identity';
import type { Account } from './identity';
import { createMemo } from './memo';
import { MAX_RELEASE_PAGES } from './types';
import type {
  Branch, BranchProtection, CiRun, CommunityHealth, Contributor, IssueResponse, IssueResponseOptions, MergedChangeRequest, MergedChangeRequestAuthor, ProjectInfo, Release, RepoEntry, RepoProvider,
} from './types';

type Json = Record<string, unknown>;
const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const BOT = /\bbot\b|\[bot\]|^renovate|^dependabot/i;

/**
 * GitLab implementation of {@link RepoProvider} on top of REST API v4
 * (gitlab.com and self-managed).
 */
export class GitLabProvider implements RepoProvider {
  readonly platform = 'gitlab' as const;
  /** Requests that several rules share are sent once per repository and run. */
  private readonly once = createMemo();
  private readonly id: string;
  private readonly host: string;
  private readonly graphqlUrl: string;

  /**
   * @param owner namespace, may contain sub groups (`group/sub`)
   * @param repo project slug
   * @param http client configured with {@link gitlabClient}
   * @param baseUrl web URL of the instance, default `https://gitlab.com`
   */
  constructor(
    private readonly owner: string,
    repo: string,
    private readonly http: HttpClient,
    baseUrl = publicUrl('gitlab'),
  ) {
    this.id = encodeURIComponent(`${owner}/${repo}`);
    this.host = new URL(baseUrl).host;
    this.graphqlUrl = `${baseUrl.replace(/\/$/, '')}/api/graphql`;
  }

  private get p(): string {
    return `/projects/${this.id}`;
  }

  getProject(): Promise<ProjectInfo> {
    return this.once('project', () => this.loadProject());
  }

  private loadProject(): Promise<ProjectInfo> {
    return this.http.get<Json>(this.p, { license: true }).then(({ data }) => {
      const ns = (data.namespace ?? {}) as Json;
      const license = data.license as Json | null | undefined;
      return {
        host: this.host,
        defaultBranch: str(data.default_branch) ?? 'main',
        forks: num(data.forks_count),
        stars: num(data.star_count),
        watchers: undefined,
        archived: data.archived === true,
        disabled: false,
        isPublic: data.visibility === 'public',
        isFork: data.forked_from_project !== undefined && data.forked_from_project !== null,
        createdAt: str(data.created_at),
        pushedAt: undefined,
        lastProjectActivity: str(data.last_activity_at),
        license: str(license?.key)?.toUpperCase() === 'OTHER' ? undefined : normalizeLicense(str(license?.key)),
        wikiEnabled: data.wiki_enabled === true,
        ciConfigPath: str(data.ci_config_path) || undefined,
        issuesEnabled: data.issues_enabled !== false,
        homepage: null,
        description: (data.description as string | null | undefined) ?? null,
        ownerLogin: str(ns.full_path) ?? this.owner,
        ownerIsOrg: ns.kind === 'group',
        topNamespace: (str(ns.full_path) ?? this.owner).split('/')[0] ?? this.owner,
        isAdmin: false,
      };
    });
  }

  listBranches(): Promise<Branch[]> {
    return this.once('branches', () => this.loadBranches());
  }

  private async loadBranches(): Promise<Branch[]> {
    const items = await this.http.getAll<Json>(`${this.p}/repository/branches`);
    return items.map((b) => ({ name: String(b.name), protected: b.protected === true }));
  }

  listContributors(): Promise<Contributor[]> {
    return this.once('contributors', async () => {
      const items = await this.http.getAll<Json>(`${this.p}/repository/contributors`);
      return items.map((c) => ({ name: String(c.name), isBot: BOT.test(String(c.name)), contributions: num(c.commits) ?? 0 }));
    });
  }

  async countIssuesSince(sinceIso: string): Promise<{ open: number; total: number }> {
    // Merge requests are not part of the GitLab issues list, so `includePullRequests` has no effect.
    const { opened: open, all: total } = await this.issueCounts({ updated_after: sinceIso });
    return { open, total };
  }

  async getFile(path: string): Promise<RepoEntry | null> {
    const ref = (await this.getProject()).defaultBranch;
    try {
      const { data } = await this.http.get<Json>(`${this.p}/repository/files/${encodeURIComponent(path)}`, { ref });
      return { name: String(data.file_name), path, type: 'file', size: num(data.size) ?? 0 };
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }

  async listDir(path: string): Promise<RepoEntry[]> {
    const ref = (await this.getProject()).defaultBranch;
    try {
      const items = await this.http.getAll<Json>(`${this.p}/repository/tree`, { path: path || undefined, ref });
      return items.map((t) => ({ name: String(t.name), path: String(t.path), type: t.type === 'tree' ? 'dir' : 'file', size: 0 }));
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
    const root = await this.listDir('');
    const readme = root.find((e) => e.type === 'file' && e.name.replace(/\.[^.]*$/, '').toLowerCase() === 'readme');
    if (!readme) return null;
    const ref = (await this.getProject()).defaultBranch;
    const res = await this.http.get<string>(`${this.p}/repository/files/${encodeURIComponent(readme.path)}/raw`, { ref });
    return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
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
    const items = await this.http.getAll<Json>(`${this.p}/releases`, {}, MAX_RELEASE_PAGES);
    const releases = items
      .filter((r) => r.upcoming_release !== true)
      .map((r) => ({ name: String(r.name ?? r.tag_name), prerelease: false, publishedAt: str(r.released_at), hasNotes: (str(r.description) ?? '').trim() !== '' }));
    return { releases, capped: items.length >= MAX_RELEASE_PAGES * 100 };
  }

  /** GitLab has no owner-wide default files. */
  async hasOwnerDefaultFile(): Promise<boolean> {
    return false;
  }

  getCommunityHealth(): Promise<CommunityHealth> {
    return this.once('community', () => this.loadCommunityHealth());
  }

  private async loadCommunityHealth(): Promise<CommunityHealth> {
    const project = await this.getProject();
    const root = await this.listDir('');
    const names = (entries: RepoEntry[]): string[] => entries.map((e) => e.name.toLowerCase());
    const [docs, gitlab] = await Promise.all([this.listDir('docs'), this.listDir('.gitlab')]);
    const all = [...names(root), ...names(docs), ...names(gitlab)];
    const has = (base: string): boolean => all.some((n) => n.replace(/\.[^.]*$/, '') === base);
    const [issueT, mrT] = await Promise.all([this.listDir('.gitlab/issue_templates'), this.listDir('.gitlab/merge_request_templates')]);
    const files = {
      description: (project.description ?? '').trim() !== '',
      readme: has('readme'),
      license: has('license') || has('licence') || project.license !== undefined,
      contributing: has('contributing'),
      code_of_conduct: has('code_of_conduct'),
      issue_template: issueT.some((e) => e.type === 'file'),
      pull_request_template: mrT.some((e) => e.type === 'file'),
    };
    const met = Object.values(files).filter(Boolean).length;
    return { healthPercentage: Math.round((met / 7) * 100), files };
  }

  async getDefaultBranchProtection(): Promise<BranchProtection> {
    const project = await this.getProject();
    const name = encodeURIComponent(project.defaultBranch);
    const { data } = await this.http.get<Json>(`${this.p}/repository/branches/${name}`);
    const result: BranchProtection = { protected: data.protected === true, allowDeletions: false };
    if (!result.protected) return result;
    try {
      const { data: pb } = await this.http.get<Json>(`${this.p}/protected_branches/${name}`);
      result.allowForcePushes = pb.allow_force_push === true;
    } catch (e) {
      if (!(e instanceof HttpError) || ![401, 403, 404].includes(e.status)) throw e;
    }
    return result;
  }

  async getLastCodeActivity(): Promise<string | undefined> {
    const project = await this.getProject();
    const { data } = await this.http.get<Json[]>(`${this.p}/repository/commits`, { ref_name: project.defaultBranch, per_page: 1 });
    return str(data[0]?.committed_date);
  }

  getPagesUrl(): Promise<{ url: string; ready: boolean } | null> {
    return this.once('pages', () => this.loadPagesUrl());
  }

  private async loadPagesUrl(): Promise<{ url: string; ready: boolean } | null> {
    try {
      const { data } = await this.http.get<Json>(`${this.p}/pages`);
      const url = str(data.url);
      return url ? { url, ready: true } : null;
    } catch (e) {
      if (e instanceof HttpError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  async hasWikiPages(): Promise<boolean> {
    const project = await this.getProject();
    if (!project.wikiEnabled) return false;
    const { data } = await this.http.get<Json[]>(`${this.p}/wikis`);
    return Array.isArray(data) && data.length > 0;
  }
  async getFileText(path: string): Promise<string | null> {
    const ref = (await this.getProject()).defaultBranch;
    try {
      const { data } = await this.http.get<string>(`${this.p}/repository/files/${encodeURIComponent(path)}/raw`, { ref });
      return typeof data === 'string' ? data : JSON.stringify(data);
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }

  private async ciText(): Promise<string | null> {
    const configured = (await this.getProject()).ciConfigPath;
    return this.getFileText(configured && !configured.includes('@') && !/^https?:/.test(configured) ? configured : '.gitlab-ci.yml');
  }

  async hasCiConfig(): Promise<boolean> {
    return (await this.ciText()) !== null;
  }

  async listCiRuns(): Promise<CiRun[]> {
    const ref = (await this.getProject()).defaultBranch;
    const { data } = await this.http.get<Json[]>(`${this.p}/pipelines`, { ref, order_by: 'id', sort: 'desc', per_page: 100 });
    return data
      .filter((r) => r.source !== 'merge_request_event')
      .map((r) => ({ status: pipelineStatus(String(r.status)), createdAt: String(r.created_at) }));
  }

  async listMergedChangeRequests(sinceIso: string, limit: number): Promise<MergedChangeRequest[]> {
    const { data } = await this.http.get<Json[]>(`${this.p}/merge_requests`, { state: 'merged', order_by: 'updated_at', sort: 'desc', updated_after: sinceIso, per_page: 100 });
    const merged = data
      .filter((m) => typeof m.merged_at === 'string' && m.draft !== true && String(m.merged_at) >= sinceIso)
      .sort((a, b) => String(b.merged_at).localeCompare(String(a.merged_at)))
      .slice(0, limit);
    const out: MergedChangeRequest[] = [];
    for (const m of merged) {
      const { data: pipes } = await this.http.get<Json[]>(`${this.p}/merge_requests/${m.iid}/pipelines`);
      const status = str(pipes[0]?.status);
      out.push({ mergedAt: String(m.merged_at), checks: !status || status === 'skipped' ? 'none' : status === 'success' ? 'passed' : 'failed' });
    }
    return out;
  }

  async listMergedChangeRequestAuthors(sinceIso: string): Promise<MergedChangeRequestAuthor[]> {
    const all = await this.once('mergedAuthors', async () => {
      const { data } = await this.http.get<Json[]>(`${this.p}/merge_requests`, { state: 'merged', order_by: 'updated_at', sort: 'desc', per_page: 100 });
      return data
        .filter((m) => typeof m.merged_at === 'string')
        .map((m) => {
          const author = str(((m.author ?? {}) as Json).username);
          return { mergedAt: String(m.merged_at), author, bot: BOT.test(author ?? '') };
        })
        .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt));
    });
    return all.filter((m) => m.mergedAt >= sinceIso);
  }

  private async ciIncludes(templates: string[]): Promise<boolean> {
    const text = await this.ciText();
    return text !== null && templates.some((t) => text.includes(t));
  }

  /** GitLab has no private vulnerability reporting setting; rule36 is GitHub only. */
  async isPrivateVulnerabilityReportingEnabled(): Promise<boolean> {
    return false;
  }

  isDependencyAlertsEnabled(): Promise<boolean> {
    return this.ciIncludes(['Security/Dependency-Scanning.gitlab-ci.yml', 'Jobs/Dependency-Scanning.gitlab-ci.yml']);
  }

  isSecretScanningEnabled(): Promise<boolean> {
    return this.ciIncludes(['Security/Secret-Detection.gitlab-ci.yml', 'Jobs/Secret-Detection.gitlab-ci.yml']);
  }

  hasCodeScanning(): Promise<boolean> {
    return this.ciIncludes(['Security/SAST.gitlab-ci.yml', 'Jobs/SAST.gitlab-ci.yml']);
  }

  async countBoards(): Promise<number> {
    const { data } = await this.http.get<Json[]>(`${this.p}/boards`);
    return Array.isArray(data) ? data.length : 0;
  }

  /**
   * Number of all, open and closed issues. The header `X-Total` of the issue list is no alternative: GitLab leaves it out
   * above 10,000 issues.
   * @param filter date filters of the issue list; a filter by state has no effect
   * @throws NotDeterminableError if the answer has no numbers
   */
  private async issueCounts(filter: Record<string, string>): Promise<{ all: number; opened: number; closed: number }> {
    const { data } = await this.http.get<{ statistics?: { counts?: Json } }>(`${this.p}/issues_statistics`, filter);
    const counts = data?.statistics?.counts;
    return { all: requireNumber(counts?.all, 'statistics.counts.all'), opened: requireNumber(counts?.opened, 'statistics.counts.opened'), closed: requireNumber(counts?.closed, 'statistics.counts.closed') };
  }

  async countOldIssues(olderThanIso: string, activitySinceIso: string): Promise<{ handled: number; unhandled: number }> {
    const [handled, unhandled] = await Promise.all([
      this.issueCounts({ created_before: olderThanIso, updated_after: activitySinceIso }),
      this.issueCounts({ created_before: olderThanIso, updated_before: activitySinceIso }),
    ]);
    return { handled: handled.all, unhandled: unhandled.opened };
  }

  getAlertCounts(): Promise<{ critical: number; high: number } | null> {
    return this.once('alerts', () => this.loadAlertCounts());
  }

  private async loadAlertCounts(): Promise<{ critical: number; high: number } | null> {
    try {
      const { data } = await this.http.request<{ data?: { project?: { vulnerabilitySeveritiesCount?: { critical?: number; high?: number } | null } | null } }>(
        'POST',
        this.graphqlUrl,
        {},
        { query: 'query($p:ID!){project(fullPath:$p){vulnerabilitySeveritiesCount{critical high}}}', variables: { p: decodeURIComponent(this.id) } },
      );
      const counts = data.data?.project?.vulnerabilitySeveritiesCount;
      return counts ? { critical: counts.critical ?? 0, high: counts.high ?? 0 } : null;
    } catch (e) {
      if (e instanceof HttpError && [401, 403, 404].includes(e.status)) return null;
      throw e;
    }
  }

  async getActiveMaintainers(sinceIso: string, excludeBots: boolean): Promise<string[]> {
    const isBot = (name: string): boolean => excludeBots && BOT.test(name);
    const accounts: Account[] = [];
    const mrs = await this.http.getAll<Json>(`${this.p}/merge_requests`, { state: 'merged', updated_after: sinceIso });
    for (const m of mrs) {
      const who = (m.merge_user ?? m.merged_by) as Json | undefined;
      const name = str(who?.username);
      if (name && String(m.merged_at) >= sinceIso && !isBot(name)) accounts.push({ username: name, name: str(who?.name) });
    }
    const ref = (await this.getProject()).defaultBranch;
    const commits = await this.http.getAll<Json>(`${this.p}/repository/commits`, { ref_name: ref, since: sinceIso });
    const committers = commits
      .filter((c) => !isBot(str(c.committer_name) ?? str(c.committer_email) ?? ''))
      .map((c) => ({ name: str(c.committer_name), email: str(c.committer_email) }));
    return distinctPeople(accounts, committers);
  }

  async getIssueResponses(sinceIso: string, limit: number, options: IssueResponseOptions = {}): Promise<IssueResponse[]> {
    const excludeTeam = options.excludeTeam === true;
    const listed = (await this.http.get<Json[]>(`${this.p}/issues`, { created_after: sinceIso, order_by: 'created_at', sort: 'desc', per_page: excludeTeam ? 50 : limit })).data;
    const members = await this.http.getAll<Json>(`${this.p}/members/all`).catch((e: unknown) => {
      if (e instanceof HttpError && [401, 403].includes(e.status)) throw new HttpError(403, 'Member list is not readable');
      throw e;
    });
    const maintainerIds = new Set(members.filter((m) => Number(m.access_level) >= 30).map((m) => Number(m.id)));
    const byTeam = (i: Json): boolean => {
      const author = (i.author ?? {}) as Json;
      return maintainerIds.has(Number(author.id)) || BOT.test(String(author.username ?? ''));
    };
    const issues = listed.filter((i) => !excludeTeam || !byTeam(i)).slice(0, limit);
    const out: IssueResponse[] = [];
    for (const i of issues) {
      const notes = await this.http.getAll<Json>(`${this.p}/issues/${i.iid}/notes`, { sort: 'asc', order_by: 'created_at' });
      const authorId = Number(((i.author ?? {}) as Json).id);
      const reply = notes.find((n) => n.system !== true && maintainerIds.has(Number(((n.author ?? {}) as Json).id)) && Number(((n.author ?? {}) as Json).id) !== authorId);
      out.push({ createdAt: String(i.created_at), firstResponseAt: str(reply?.created_at) });
    }
    return out;
  }

  async countIssueClosure(sinceIso: string): Promise<{ total: number; closed: number }> {
    const { all: total, closed } = await this.issueCounts({ created_after: sinceIso });
    return { total, closed };
  }

  async getLastCommitDate(excludeBots: boolean): Promise<string | undefined> {
    const ref = (await this.getProject()).defaultBranch;
    const { data } = await this.http.get<Json[]>(`${this.p}/repository/commits`, { ref_name: ref, per_page: excludeBots ? 30 : 1 });
    return str(data.find((c) => !(excludeBots && BOT.test(String(c.author_name ?? ''))))?.committed_date);
  }
}

/** Maps a GitLab pipeline status to a normalized status. */
function pipelineStatus(status: string): CiRun['status'] {
  if (status === 'success') return 'success';
  if (status === 'failed') return 'failed';
  if (['canceled', 'cancelled', 'skipped', 'manual'].includes(status)) return 'ignored';
  return 'running';
}

const GITLAB_LICENSES: Record<string, string> = {
  mit: 'MIT',
  'apache-2.0': 'Apache-2.0',
  'bsd-2-clause': 'BSD-2-Clause',
  'bsd-3-clause': 'BSD-3-Clause',
  'gpl-2.0': 'GPL-2.0',
  'gpl-3.0': 'GPL-3.0',
  'lgpl-3.0': 'LGPL-3.0',
  'agpl-3.0': 'AGPL-3.0',
  'mpl-2.0': 'MPL-2.0',
  'epl-2.0': 'EPL-2.0',
  isc: 'ISC',
  unlicense: 'Unlicense',
};

/**
 * Maps a GitLab license key (lower-case SPDX-like) to its canonical SPDX id.
 * @param key GitLab `license.key`
 * @returns SPDX id, the key itself if unknown, or `undefined` without a key
 */
export function normalizeLicense(key: string | undefined): string | undefined {
  if (!key) return undefined;
  return GITLAB_LICENSES[key.toLowerCase()] ?? key;
}

/**
 * Creates the HTTP client for GitLab.
 * @param token personal or project access token with `read_api`
 * @param baseUrl web URL of the instance, default `https://gitlab.com`
 */
export function gitlabClient(token: string | undefined, baseUrl = publicUrl('gitlab'), opts: Partial<ConstructorParameters<typeof HttpClient>[0]> = {}): HttpClient {
  return new HttpClient({
    baseUrl: `${baseUrl.replace(/\/$/, '')}/api/v4`,
    headers: token ? { 'private-token': token } : {},
    ...opts,
  });
}
