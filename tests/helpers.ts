// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import type { Config, Platform, RuleConfig, RuleContext, Services } from '../src/core/types';
import { validateConfigData, parseConfigText } from '../src/core/validate';
import type { ProjectInfo, RepoProvider } from '../src/providers/types';

/** Reference configuration with all rules. */
export const referenceConfig: Config = validateConfigData(parseConfigText(readFileSync('config/config.json', 'utf8'), 'config.json'));

/**
 * Rule config from the reference config with config overrides.
 * @param id rule id
 * @param overrides values merged into `config`
 */
export function ruleConfig(id: string, overrides: Record<string, unknown> = {}): RuleConfig {
  const base = referenceConfig.rules[id]!;
  return { ...base, config: { ...base.config, ...overrides } };
}

export const NOW = new Date('2026-06-01T00:00:00Z');

export const baseProject: ProjectInfo = {
  host: 'github.com', defaultBranch: 'main', forks: 20, stars: 50, watchers: 30, archived: false, disabled: false, isPublic: true, isFork: false,
  createdAt: '2020-01-01T00:00:00Z', pushedAt: '2026-05-20T00:00:00Z', lastProjectActivity: '2026-05-25T00:00:00Z', license: 'MIT', wikiEnabled: true,
  issuesEnabled: true, homepage: null, description: 'd', ownerLogin: 'o', ownerIsOrg: true, topNamespace: 'o', isAdmin: false,
};

/**
 * Builds a fake provider; every method has a harmless default that can be overridden.
 * @param over overrides for provider members
 * @param project overrides for the project object
 * @param platform platform of the provider
 */
export function fakeProvider(over: Partial<RepoProvider> = {}, project: Partial<ProjectInfo> = {}, platform: Platform = 'github'): RepoProvider {
  return {
    platform,
    getProject: async () => ({ ...baseProject, ...project }),
    listBranches: async () => [],
    listContributors: async () => [],
    countIssuesSince: async () => ({ open: 0, total: 0 }),
    getFile: async () => null,
    listDir: async () => [],
    getReadmeText: async () => null,
    listReleases: async () => [],
    releasesCapped: async () => false,
    getCommunityHealth: async () => ({ healthPercentage: 100, files: { description: true, readme: true, license: true, contributing: true, code_of_conduct: true, issue_template: true, pull_request_template: true } }),
    hasOwnerDefaultFile: async () => false,
    getDefaultBranchProtection: async () => ({ protected: false }),
    getLastCodeActivity: async () => undefined,
    getPagesUrl: async () => null,
    hasWikiPages: async () => false,
    hasCiConfig: async () => false,
    listCiRuns: async () => [],
    listMergedChangeRequests: async () => [],
    isDependencyAlertsEnabled: async () => false,
    isPrivateVulnerabilityReportingEnabled: async () => false,
    isSecretScanningEnabled: async () => false,
    hasCodeScanning: async () => false,
    getFileText: async () => null,
    countBoards: async () => 0,
    countOldIssues: async () => ({ handled: 0, unhandled: 0 }),
    getAlertCounts: async () => null,
    getActiveMaintainers: async () => [],
    listMergedChangeRequestAuthors: async () => [],
    getIssueResponses: async () => [],
    countIssueClosure: async () => ({ total: 0, closed: 0 }),
    getLastCommitDate: async () => undefined,
    ...over,
  } as RepoProvider;
}

/**
 * Builds a rule context with a fixed clock.
 * @param provider provider to use
 * @param services service overrides
 * @param repo repo overrides
 */
export function ctxOf(provider: RepoProvider, services: Services = {}, repo: Partial<RuleContext['repo']> = {}): RuleContext<RepoProvider> {
  return { repo: { platform: provider.platform, owner: 'o', repo: 'r', ...repo }, provider, services: { now: () => NOW, ...services } };
}
