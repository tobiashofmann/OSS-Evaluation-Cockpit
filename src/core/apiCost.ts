// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Platform } from './types';

/** The minimal shape of a rule's effective settings needed to estimate its API cost. */
export interface EffectiveRule {
  enabled: boolean;
  config: Record<string, unknown>;
}

/** Estimated GitHub API cost of one rule. */
export interface RuleApiCost {
  /**
   * Estimated GitHub REST/GraphQL requests for one evaluation of this rule, not counting the repository info
   * request (`GET /repos/{owner}/{repo}`), which every rule that needs it shares: the provider fetches it once per
   * repository and reuses the same response. This is the typical number, not the worst case: rules that stop early
   * (file paths, merged pull requests) count what a measured run needed on average. Every list is assumed to fit in
   * one page of 100 entries, so large repositories need more.
   */
  requests: number;
  /** Of `requests`, how many go through the Search API (`/search/...`), which has its own, much lower limit (30 requests per minute, regardless of token) instead of the main 5,000-per-hour budget. */
  searchRequests: number;
  /** Whether any of the requests is a GraphQL call. GraphQL is billed in points against its own limit, separate from REST. */
  graphql: boolean;
}

const num = (cfg: Record<string, unknown>, key: string, fallback: number): number => (typeof cfg[key] === 'number' ? (cfg[key] as number) : fallback);
const list = (cfg: Record<string, unknown>, key: string, fallback: string[]): string[] => (Array.isArray(cfg[key]) ? (cfg[key] as string[]) : fallback);
const flag = (cfg: Record<string, unknown>, key: string, fallback: boolean): boolean => (typeof cfg[key] === 'boolean' ? (cfg[key] as boolean) : fallback);
const rest = (requests: number): RuleApiCost => ({ requests, searchRequests: 0, graphql: false });
const search = (requests: number): RuleApiCost => ({ requests, searchRequests: requests, graphql: false });
const gql = (requests: number): RuleApiCost => ({ requests, searchRequests: 0, graphql: true });
const NONE = rest(0);

/** Default search paths of the file-existence rules (18, 34, 35), see `src/rules/util.ts`. */
const DEFAULT_SEARCH_PATHS = ['', '.github', '.gitlab', 'docs'];

/**
 * Shares measured by counting every GitHub request of one run over 72 public projects (December 2026). They only decide
 * how many requests a rule that can stop early typically needs. `found`: the first path already has the file.
 */
const MEASURED = {
  securityFound: 0.33, securityOwnerRequests: 1, conductFound: 0.4, contributingFound: 0.6, updatesFound: 0.45, docsFound: 0.4,
  licenseUnrecognized: 0.06, changelogNeeded: 0.24, changelogFound: 0.2, mergedPrs: 0.63,
};

/**
 * Typical number of requests to look for a file in several paths, one after the other.
 * @param paths number of paths
 * @param found share of projects where the first path has the file; the others are assumed to need all paths
 */
const probes = (paths: number, found: number): number => (paths === 0 ? 0 : 1 + (1 - found) * (paths - 1));

/**
 * Typical cost of a community file rule (34, 35): the search paths, plus one more request for the GitHub community
 * profile if the file was not found there and `includeOrgDefaults` (default on) allows the fallback.
 */
function communityFileCost(cfg: Record<string, unknown>, found: number): RuleApiCost {
  return rest(Math.round(probes(list(cfg, 'searchPaths', DEFAULT_SEARCH_PATHS).length, found)) + (flag(cfg, 'includeOrgDefaults', true) ? 1 : 0));
}

/** Number of file paths `dependencyUpdates` of rule 39 tries on GitHub. */
const UPDATE_PATHS = 8;
/** Cost of one named check of rule 39: `codeScanning` is one request; `dependencyUpdates` stops at the first file. */
const RULE39_CHECK_COST: Record<string, number> = { codeScanning: 1, dependencyUpdates: Math.round(probes(UPDATE_PATHS, MEASURED.updatesFound)) };

function checksCost(cfg: Record<string, unknown>, costOf: Record<string, number>, defaultChecks: string[]): RuleApiCost {
  const checks = list(cfg, 'checks', defaultChecks);
  return rest(checks.reduce((sum, c) => sum + (costOf[c] ?? 0), 0));
}

/**
 * Estimators for the built-in rules (GitHub only), keyed by rule id. A rule id missing here is not modeled (for
 * example a plugin rule); callers treat that as "unknown", not as zero.
 */
const ESTIMATORS: Record<string, (cfg: Record<string, unknown>) => RuleApiCost> = {
  rule1: () => rest(1), // listBranches
  rule2: () => rest(1), // listBranches (shared with rule1)
  rule3: () => search(2), // two Search API counts (all, open)
  rule4: () => rest(1), // listContributors (shared with rule44)
  rule5: () => NONE, // license: repository info only; the package.json only if no license was recognized, which is rare
  rule6: () => NONE, // wiki flag from the shared repository info; the page check uses git smart HTTP, not the API
  rule7: () => NONE,
  rule8: () => NONE,
  rule9: () => NONE,
  rule10: () => NONE,
  rule11: () => rest(1), // README
  rule12: () => rest(1), // releases
  rule13: () => rest(1), // community profile
  rule14: () => rest(2), // default branch + (protection details or ruleset check)
  rule15: () => NONE,
  rule16: () => NONE, // both date fields come from the cached repository info
  rule17: () => NONE, // npm registry, not GitHub
  // Search paths, then up to 3 folders of the owner's .github repository (asked only if the file is missing).
  rule18: (cfg) => rest(Math.round(probes(list(cfg, 'searchPaths', DEFAULT_SEARCH_PATHS).length, MEASURED.securityFound)) + (flag(cfg, 'includeOrgDefaults', true) ? MEASURED.securityOwnerRequests : 0)),
  rule19: (cfg) => rest(list(cfg, 'sources', ['homepage', 'pages']).includes('pages') ? 1 : 0), // the website fetch itself is not a GitHub request
  rule20: () => rest(2), // workflows + runs
  rule21: (cfg) => rest(1 + 2 * Math.round(Math.min(num(cfg, 'prsToCheck', 5), 30) * MEASURED.mergedPrs)), // PR list + check-runs/status per PR; many projects have fewer recent PRs
  rule22: () => NONE, // only runs with admin rights on the repository (then one request), which is rare
  rule23: () => gql(1),
  rule24: () => rest(1), // community profile (shared with rule13)
  rule25: (cfg) => rest(4 + (flag(cfg, 'includeOrgDefaults', true) ? 1 : 0)), // issue template dir + 3 single-file checks + optional community profile
  rule26: () => search(2), // two Search API counts
  rule27: (cfg) => rest(list(cfg, 'sources', ['osv', 'alerts']).includes('alerts') ? 1 : 0), // only the alerts source is GitHub; osv/npm are external
  rule28: (cfg) => rest(list(cfg, 'sources', ['osv', 'alerts']).includes('alerts') ? 1 : 0),
  rule29: () => gql(1), // further pages only while fewer than `min` people are found
  rule30: () => NONE, // OpenSSF Scorecard API, not GitHub
  rule31: () => rest(1), // releases (shared with rule12)
  rule32: () => gql(3), // issues with comments + active maintainers + merged PR authors (GitHub)
  rule33: () => NONE, // npm registry, not GitHub
  rule34: (cfg) => communityFileCost(cfg, MEASURED.conductFound),
  rule35: (cfg) => communityFileCost(cfg, MEASURED.contributingFound),
  rule36: () => rest(1), // private vulnerability reporting setting
  rule37: () => search(2),
  rule38: () => rest(1), // commits
  rule39: (cfg) => checksCost(cfg, RULE39_CHECK_COST, ['dependencyUpdates', 'codeScanning']),
  rule40: () => rest(1), // README (shared with rule11)
  // Repository info first; the license files and the LICENSES folder only if no license was recognized.
  rule41: (cfg) => rest(flag(cfg, 'acceptLicenseFiles', true) ? Math.round(MEASURED.licenseUnrecognized * (list(cfg, 'filenames', ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING']).length + 1)) : 0),
  // Releases first, then one request per changelog file and search path, only if the newest release has no notes.
  rule42: (cfg) => {
    const files = probes(list(cfg, 'searchPaths', ['', 'docs']).length * list(cfg, 'filenames', ['CHANGELOG.md', 'CHANGES.md', 'HISTORY.md']).length, MEASURED.changelogFound);
    return rest(flag(cfg, 'acceptReleaseNotes', true) ? 1 + Math.round(MEASURED.changelogNeeded * files) : Math.round(files));
  },
  rule43: () => NONE, // npm registry, not GitHub
  rule44: () => rest(1), // contributors (shared with rule4)
  rule45: () => NONE,
  rule46: () => NONE,
  // Docs folders, Pages and, for guidance projects, the README.
  rule47: (cfg) => rest(Math.round(probes(list(cfg, 'docsPaths', ['docs', 'doc', 'documentation']).length, MEASURED.docsFound)) + (flag(cfg, 'acceptWebsite', true) ? 1 : 0) + (num(cfg, 'guidanceReadmeMinLength', 2000) > 0 ? 1 : 0)),
  rule48: () => NONE, // npm registry, not GitHub
  rule49: () => gql(1), // merged PR authors (shared with rule32)
};

/** The community profile, which the file rules only read as a fallback for organization defaults. */
const orgDefaults = (cfg: Record<string, unknown>): string[] => (flag(cfg, 'includeOrgDefaults', true) ? ['community'] : []);
/** The Dependabot alerts, read only for the source `alerts`. */
const alerts = (cfg: Record<string, unknown>): string[] => (list(cfg, 'sources', ['osv', 'alerts']).includes('alerts') ? ['alerts'] : []);

/**
 * Requests in a rule's cost that the provider sends only once for all rules (`src/providers/github.ts`): each name
 * stands for one request.
 */
const SHARED_REQUESTS: Record<string, (cfg: Record<string, unknown>) => string[]> = {
  rule4: () => ['contributors'],
  rule44: () => ['contributors'],
  rule19: (cfg) => (list(cfg, 'sources', ['homepage', 'pages']).includes('pages') ? ['pages'] : []),
  rule47: (cfg) => [...(flag(cfg, 'acceptWebsite', true) ? ['pages'] : []), ...(num(cfg, 'guidanceReadmeMinLength', 2000) > 0 ? ['readme'] : [])],
  rule42: (cfg) => (flag(cfg, 'acceptReleaseNotes', true) ? ['releases'] : []),
  rule1: () => ['branches'],
  rule2: () => ['branches'],
  rule11: () => ['readme'],
  rule40: () => ['readme'],
  rule12: () => ['releases'],
  rule31: () => ['releases'],
  rule13: () => ['community'],
  rule24: () => ['community'],
  rule25: orgDefaults,
  rule34: orgDefaults,
  rule35: orgDefaults,
  rule27: alerts,
  rule28: alerts,
  rule32: () => ['mergedAuthors'],
  rule49: () => ['mergedAuthors'],
};

/**
 * Estimates the GitHub API requests one rule needs, standing alone.
 * @param ruleId rule id, e.g. `rule5`
 * @param config the rule's effective thresholds (`config.rules.<id>.config`, or a variant's merged config)
 * @returns the estimate, or `undefined` for a rule this app does not model (for example a plugin rule)
 */
export function estimateRuleApiCost(ruleId: string, config: Record<string, unknown>): RuleApiCost | undefined {
  return ESTIMATORS[ruleId]?.(config);
}

/** Estimated GitHub API cost of a whole configuration (one evaluation, one repository). */
export interface ConfigApiCost {
  /** Total requests, including the one repository-info request shared by every rule that needs it. */
  total: number;
  /** Cost per rule id, for the rules that are enabled and modeled (unmodeled rules are left out). */
  perRule: Record<string, RuleApiCost>;
  /** How many of `total` go through the Search API (see {@link RuleApiCost.searchRequests}). */
  searchRequests: number;
  /** Whether any enabled, modeled rule uses GraphQL. */
  usesGraphQl: boolean;
}

/** The one request every rule that reads repository info (almost all of them) shares. */
const SHARED_PROJECT_REQUEST = 1;

/**
 * Estimates the GitHub API requests needed to evaluate a set of rules once, for one repository (see
 * {@link RuleApiCost.requests} for the assumptions).
 * Only modeled for GitHub: GitLab has its own, differently structured rate limits, so this returns `undefined` for
 * a GitLab project.
 * @param rules effective rule settings (`config.rules`, or a variant's merged `rules`)
 * @param platform the repository's platform
 */
export function estimateApiCost(rules: Record<string, EffectiveRule>, platform: Platform): ConfigApiCost | undefined {
  if (platform !== 'github') return undefined;
  const perRule: Record<string, RuleApiCost> = {};
  for (const [id, rule] of Object.entries(rules)) {
    if (!rule.enabled) continue;
    const cost = estimateRuleApiCost(id, rule.config);
    if (cost) perRule[id] = cost;
  }
  const shared = Object.keys(perRule).flatMap((id) => SHARED_REQUESTS[id]?.(rules[id]!.config) ?? []);
  // Each shared request is part of the cost of every rule that uses it, but sent only once.
  const repeated = shared.length - new Set(shared).size;
  return {
    total: SHARED_PROJECT_REQUEST + Object.values(perRule).reduce((sum, c) => sum + c.requests, 0) - repeated,
    perRule,
    searchRequests: Object.values(perRule).reduce((sum, c) => sum + c.searchRequests, 0),
    usesGraphQl: Object.values(perRule).some((c) => c.graphql),
  };
}
