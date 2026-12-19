// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Provider } from '../core/types';

/** Normalized project data; numeric fields are `undefined` if the API did not return a number. */
export interface ProjectInfo {
  /** Web URL host, e.g. `github.com`. */
  host: string;
  defaultBranch: string;
  forks?: number;
  stars?: number;
  /** Watchers (GitHub only). */
  watchers?: number;
  archived: boolean;
  /** GitHub `disabled`; always `false` on GitLab. */
  disabled: boolean;
  isPublic: boolean;
  isFork: boolean;
  /** ISO date strings as delivered by the API. */
  createdAt?: string;
  /** GitHub `pushed_at` / GitLab last commit is fetched separately via `getLastCodeActivity`. */
  pushedAt?: string;
  /** GitHub `updated_at` / GitLab `last_activity_at`. */
  lastProjectActivity?: string;
  /** SPDX id (GitHub) or license key (GitLab, upper-cased by the provider to SPDX-like). `undefined` if none. */
  license?: string;
  wikiEnabled: boolean;
  /** Path of the CI configuration (GitLab `ci_config_path`), if set. */
  ciConfigPath?: string;
  /** GitHub secret scanning status; `undefined` if not visible to the token. */
  secretScanning?: boolean;
  /** Issues feature enabled (GitHub `has_issues`, GitLab `issues_enabled`). */
  issuesEnabled: boolean;
  homepage?: string | null;
  description?: string | null;
  ownerLogin: string;
  /** Owner is an organization / group, not a personal account. */
  ownerIsOrg: boolean;
  /** First path segment of the owner namespace. */
  topNamespace: string;
  /** Token has admin rights on the repo (GitHub `permissions.admin`). */
  isAdmin: boolean;
}

/** Normalized CI run result. */
export interface CiRun {
  /** `ignored` = cancelled/skipped, `running` = not finished. */
  status: 'success' | 'failed' | 'ignored' | 'running';
  createdAt: string;
}

/** A merged pull/merge request with the state of its automatic checks. */
export interface MergedChangeRequest {
  mergedAt: string;
  /** `none` = no automatic check existed. */
  checks: 'passed' | 'failed' | 'none';
}

/** Author of a merged pull/merge request. */
export interface MergedChangeRequestAuthor {
  mergedAt: string;
  /** Login or username, `undefined` for a deleted account. */
  author?: string;
  /** `true` for a bot account (GitHub app, `[bot]` suffix, dependabot, renovate). */
  bot: boolean;
}

/** First response to an issue by someone other than the author (maintainer). */
/** Options of {@link RepoProvider.getIssueResponses}. */
export interface IssueResponseOptions {
  excludeTeam?: boolean;
  maintainers?: string[];
}

export interface IssueResponse {
  createdAt: string;
  firstResponseAt?: string;
}

/** Branch with protection flag. */
export interface Branch {
  name: string;
  protected: boolean;
}

/** Contributor; `isBot` is detected by the provider. */
export interface Contributor {
  name: string;
  isBot: boolean;
  /** Number of commits (GitHub `contributions`, GitLab `commits`); 0 if the API gives none. */
  contributions: number;
}

/** Entry of a file or directory listing. */
export interface RepoEntry {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size: number;
}

/** Most pages (of 100) of releases read per repository. Some projects have thousands, and the rules need the newest. */
export const MAX_RELEASE_PAGES = 3;

/** Release; drafts are already excluded by providers. */
export interface Release {
  name: string;
  prerelease: boolean;
  /** Publication date (GitHub `published_at`, GitLab `released_at`). */
  publishedAt?: string;
  /** The release has release notes (GitHub `body`, GitLab `description`). */
  hasNotes: boolean;
}

/** Community standards (GitHub profile; computed on GitLab, see RULES.md rule13). */
export interface CommunityHealth {
  /** 0-100 */
  healthPercentage?: number;
  /** Presence per standard file/feature. */
  files: Record<'description' | 'readme' | 'license' | 'contributing' | 'code_of_conduct' | 'issue_template' | 'pull_request_template', boolean>;
}

/** Branch protection details of the default branch. */
export interface BranchProtection {
  protected: boolean;
  /** `undefined` if the details need rights the token does not have. */
  requiredApprovals?: number;
  allowForcePushes?: boolean;
  allowDeletions?: boolean;
  /** GitHub only: the branch is covered by a repository ruleset. */
  rulesetProtected?: boolean;
}

/**
 * Normalized repository access used by all rules. Implemented by GitHub and GitLab; rules
 * never use an HTTP client directly. Methods throw `HttpError` for failed requests, except
 * where documented to return `null`/empty on 404.
 */
export interface RepoProvider extends Provider {
  /** Project object, fetched once and cached. @throws HttpError (404: project missing or no access) */
  getProject(): Promise<ProjectInfo>;
  /** All branches (paginated). */
  listBranches(): Promise<Branch[]>;
  /** All contributors (paginated), cached. */
  listContributors(): Promise<Contributor[]>;
  /** Issues updated since the given ISO date: how many there are and how many of them are open. Pull requests are included only if requested (GitHub). */
  countIssuesSince(sinceIso: string, includePullRequests?: boolean): Promise<{ open: number; total: number }>;
  /** File info for a path on the default branch, or `null` if missing or a directory. */
  getFile(path: string): Promise<RepoEntry | null>;
  /** Directory listing on the default branch; empty if missing. */
  listDir(path: string): Promise<RepoEntry[]>;
  /** Decoded README text, or `null` if there is none. */
  getReadmeText(): Promise<string | null>;
  /** The newest releases, newest first, without drafts; at most {@link MAX_RELEASE_PAGES} pages of 100 are read. */
  listReleases(): Promise<Release[]>;
  /** Tells whether {@link listReleases} stopped at its limit, so older releases may exist that it does not contain. */
  releasesCapped(): Promise<boolean>;
  /** Community health / computed equivalent. */
  getCommunityHealth(): Promise<CommunityHealth>;
  /**
   * Tells whether the owner provides the file as a default for all its repositories (GitHub: the owner's `.github`
   * repository, in its root, `.github/` or `docs/`). Platforms without such defaults answer `false`.
   * @param filename exact file name, e.g. `SECURITY.md`
   * @param requireNonEmpty the file must not be empty
   */
  hasOwnerDefaultFile(filename: string, requireNonEmpty: boolean): Promise<boolean>;
  /** Protection of the default branch. */
  getDefaultBranchProtection(): Promise<BranchProtection>;
  /** Date (ISO) of the latest commit on the default branch. */
  getLastCodeActivity(): Promise<string | undefined>;
  /** Pages site (`ready` = built/deployed), or `null` if none; cached. */
  getPagesUrl(): Promise<{ url: string; ready: boolean } | null>;
  /** Whether the wiki has at least one page. */
  hasWikiPages(): Promise<boolean>;

  /** `true` if a CI configuration exists (GitHub: active workflow, GitLab: CI file). */
  hasCiConfig(): Promise<boolean>;
  /** Completed or running CI runs on the default branch, newest first, without pull/merge request runs. */
  listCiRuns(): Promise<CiRun[]>;
  /** Latest merged non-draft pull/merge requests since the date (newest merge first, at most `limit`). */
  listMergedChangeRequests(sinceIso: string, limit: number): Promise<MergedChangeRequest[]>;
  /**
   * Authors of the pull/merge requests merged since the date, newest merge first. Read from the 100 most recently
   * updated merged requests, so at most 100 entries.
   */
  listMergedChangeRequestAuthors(sinceIso: string): Promise<MergedChangeRequestAuthor[]>;
  /** Private vulnerability reporting is enabled (GitHub only; GitLab has no such setting and returns `false`). */
  isPrivateVulnerabilityReportingEnabled(): Promise<boolean>;
  /** Dependency alerts enabled (GitHub: Dependabot alerts, GitLab: dependency scanning template). @throws HttpError 403 if not readable */
  isDependencyAlertsEnabled(): Promise<boolean>;
  /** Secret scanning enabled. @throws NotDeterminableError-compatible HttpError 403 if not readable */
  isSecretScanningEnabled(): Promise<boolean>;
  /** Code scanning configured (GitHub: analyses exist, GitLab: SAST template). */
  hasCodeScanning(): Promise<boolean>;
  /** Text of a file on the default branch, `null` if missing. */
  getFileText(path: string): Promise<string | null>;
  /** Number of project boards (GitHub Projects v2, GitLab issue boards). */
  countBoards(includeClosed: boolean): Promise<number>;
  /** Old issues (created before `olderThanIso`): handled = changed since `activitySinceIso`, unhandled = open and not changed. */
  countOldIssues(olderThanIso: string, activitySinceIso: string): Promise<{ handled: number; unhandled: number }>;
  /** Open critical/high alerts, or `null` if not available (rights, tier). */
  getAlertCounts(): Promise<{ critical: number; high: number } | null>;
  /**
   * Distinct active maintainers (merged a PR/MR or committed to the default branch since the date).
   * @param enough GitHub: read on until this many people are found or the whole time since the date is covered; without
   * it only the 100 most recently updated PRs and the 100 newest commits are read. GitLab always reads everything.
   * @throws NotDeterminableError if `enough` people were not found within the page limit
   */
  getActiveMaintainers(sinceIso: string, excludeBots: boolean, enough?: number): Promise<string[]>;
  /**
   * Latest issues created since the date with their first maintainer response.
   * @param options.excludeTeam skip issues opened by the team or by bots before `limit` applies
   * @param options.maintainers logins that count as team in addition to the platform's roles (GitHub: people whose
   *   org membership is private appear as CONTRIBUTOR); GitLab reads its member list and ignores this
   */
  getIssueResponses(sinceIso: string, limit: number, options?: IssueResponseOptions): Promise<IssueResponse[]>;
  /** Issues created since the date: total and closed. */
  countIssueClosure(sinceIso: string): Promise<{ total: number; closed: number }>;
  /** Committer date (ISO) of the newest commit on the default branch (bots skipped if requested). */
  getLastCommitDate(excludeBots: boolean): Promise<string | undefined>;
}
