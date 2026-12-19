// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { estimateApiCost, estimateRuleApiCost } from '../src/core/apiCost';
import type { EffectiveRule } from '../src/core/apiCost';

const config = JSON.parse(readFileSync('config/config.json', 'utf8')) as { rules: Record<string, { enabled: boolean; config: Record<string, unknown> }> };

describe('estimateRuleApiCost', () => {
  it('is unmodeled for an unknown or plugin rule id', () => {
    expect(estimateRuleApiCost('my-plugin-rule', {})).toBeUndefined();
  });

  it('counts simple list/detail rules as one request', () => {
    for (const id of ['rule1', 'rule2', 'rule4', 'rule11', 'rule12', 'rule13', 'rule24', 'rule31', 'rule38']) {
      expect(estimateRuleApiCost(id, {}), id).toEqual({ requests: 1, searchRequests: 0, graphql: false });
    }
  });

  it('counts repository-info-only rules as zero, since that request is shared', () => {
    for (const id of ['rule5', 'rule6', 'rule7', 'rule8', 'rule9', 'rule10', 'rule15', 'rule16']) {
      expect(estimateRuleApiCost(id, {}), id).toEqual({ requests: 0, searchRequests: 0, graphql: false });
    }
  });

  it('counts external (non-GitHub) rules as zero GitHub requests', () => {
    for (const id of ['rule17', 'rule30', 'rule33']) {
      expect(estimateRuleApiCost(id, {}), id).toEqual({ requests: 0, searchRequests: 0, graphql: false });
    }
  });

  it('rule14 always needs the default-branch request plus one more (protection or ruleset)', () => {
    expect(estimateRuleApiCost('rule14', {})!.requests).toBe(2);
    expect(estimateRuleApiCost('rule14', { minRequiredApprovals: 2, disallowForcePushes: true })!.requests).toBe(2);
  });

  it('rule18 counts the typical number of search paths, not all of them', () => {
    expect(estimateRuleApiCost('rule18', { includeOrgDefaults: false })).toEqual({ requests: 3, searchRequests: 0, graphql: false });
    expect(estimateRuleApiCost('rule18', { searchPaths: [''], includeOrgDefaults: false })!.requests).toBe(1);
    expect(estimateRuleApiCost('rule18', { searchPaths: [], includeOrgDefaults: false })!.requests).toBe(0);
  });

  it('rule18 adds one request for the owner-wide default, which is only asked if the file is missing', () => {
    expect(estimateRuleApiCost('rule18', {})!.requests).toBe(4);
  });

  it('community file rules (34, 35) add one request for the org-default fallback unless disabled', () => {
    expect(estimateRuleApiCost('rule34', {})!.requests).toBe(4); // typically 3 of 4 search paths + 1 community profile
    expect(estimateRuleApiCost('rule35', { includeOrgDefaults: false })!.requests).toBe(2);
    expect(estimateRuleApiCost('rule34', { searchPaths: [''], includeOrgDefaults: false })!.requests).toBe(1);
  });

  it('rule21 scales with prsToCheck, capped at 30, one list request plus two per PR typically found', () => {
    expect(estimateRuleApiCost('rule21', {})!.requests).toBe(7); // default prsToCheck: 5, typically 3 found -> 1 + 6
    expect(estimateRuleApiCost('rule21', { prsToCheck: 2 })!.requests).toBe(3);
    expect(estimateRuleApiCost('rule21', { prsToCheck: 1000 })!.requests).toBe(39); // capped at 30, 19 of them found
  });

  it('rule19 only costs a request when "pages" is a source', () => {
    expect(estimateRuleApiCost('rule19', {})!.requests).toBe(1); // default sources include pages
    expect(estimateRuleApiCost('rule19', { sources: ['homepage'] })!.requests).toBe(0);
  });

  it('rule22 costs nothing, because it only runs with admin rights on the repository', () => {
    expect(estimateRuleApiCost('rule22', {})!.requests).toBe(0);
  });

  it('ignores a check name it does not know the cost of', () => {
    expect(estimateRuleApiCost('rule39', { checks: ['a-plugin-check'] })!.requests).toBe(0);
  });

  it('rule39 charges 5 of 8 possible requests for dependencyUpdates and 1 for codeScanning', () => {
    expect(estimateRuleApiCost('rule39', {})!.requests).toBe(6);
    expect(estimateRuleApiCost('rule39', { checks: ['codeScanning'] })!.requests).toBe(1);
  });

  it('rule25 adds the community profile fallback by default', () => {
    expect(estimateRuleApiCost('rule25', {})!.requests).toBe(5);
    expect(estimateRuleApiCost('rule25', { includeOrgDefaults: false })!.requests).toBe(4);
  });

  it('rule27/rule28 only charge a request for the "alerts" source, not for "osv" (external)', () => {
    expect(estimateRuleApiCost('rule27', {})!.requests).toBe(1); // default sources: osv + alerts
    expect(estimateRuleApiCost('rule27', { sources: ['osv'] })!.requests).toBe(0);
    expect(estimateRuleApiCost('rule28', {})!.requests).toBe(1);
    expect(estimateRuleApiCost('rule28', { sources: ['osv'] })!.requests).toBe(0);
  });

  it('flags GraphQL and Search API rules', () => {
    expect(estimateRuleApiCost('rule23', {})).toEqual({ requests: 1, searchRequests: 0, graphql: true });
    expect(estimateRuleApiCost('rule29', {})!.graphql).toBe(true);
    expect(estimateRuleApiCost('rule32', {})!.graphql).toBe(true);
    expect(estimateRuleApiCost('rule26', {})).toEqual({ requests: 2, searchRequests: 2, graphql: false });
    expect(estimateRuleApiCost('rule37', {})!.searchRequests).toBe(2);
    expect(estimateRuleApiCost('rule3', {})).toEqual({ requests: 2, searchRequests: 2, graphql: false });
  });
});

describe('estimateApiCost', () => {
  it('returns undefined for GitLab (not modeled)', () => {
    expect(estimateApiCost({ rule1: { enabled: true, config: {} } }, 'gitlab')).toBeUndefined();
  });

  it('adds the one shared repository-info request on top of the enabled rules', () => {
    const rules: Record<string, EffectiveRule> = {
      rule1: { enabled: true, config: {} }, // 1
      rule5: { enabled: true, config: {} }, // 0 (repo info only)
      rule11: { enabled: false, config: {} }, // disabled, not counted
    };
    const result = estimateApiCost(rules, 'github')!;
    expect(result.total).toBe(2); // 1 shared + 1 (rule1) + 0 (rule5)
    expect(Object.keys(result.perRule)).toEqual(['rule1', 'rule5']);
    expect(result.searchRequests).toBe(0);
    expect(result.usesGraphQl).toBe(false);
  });

  it('leaves out rules it does not model, without guessing a cost for them', () => {
    const rules: Record<string, EffectiveRule> = { 'my-plugin-rule': { enabled: true, config: {} } };
    const result = estimateApiCost(rules, 'github')!;
    expect(result.total).toBe(1); // only the shared repository-info request
    expect(result.perRule).toEqual({});
  });

  it('counts the README once when rule11 and rule40 are both enabled', () => {
    const both: Record<string, EffectiveRule> = { rule11: { enabled: true, config: {} }, rule40: { enabled: true, config: {} } };
    expect(estimateApiCost(both, 'github')!.total).toBe(2); // 1 shared repo info + 1 README
    expect(estimateApiCost({ rule40: { enabled: true, config: {} } }, 'github')!.total).toBe(2);
  });

  it('avoids double-counting the shared vulnerability data when rule27 and rule28 are both enabled', () => {
    const both: Record<string, EffectiveRule> = {
      rule27: { enabled: true, config: {} }, // 1 (alerts)
      rule28: { enabled: true, config: {} }, // 1 (alerts), same cached fetch as rule27
    };
    expect(estimateApiCost(both, 'github')!.total).toBe(2); // 1 shared repo info + 1 (not 2) for the alerts fetch
    const only28: Record<string, EffectiveRule> = { rule27: { enabled: true, config: {} } };
    expect(estimateApiCost(only28, 'github')!.total).toBe(2); // 1 shared repo info + 1 alerts
  });

  it('estimates the rules 41 to 48', () => {
    for (const id of ['rule43', 'rule45', 'rule46', 'rule48']) expect(estimateRuleApiCost(id, {})!.requests, id).toBe(0);
    expect(estimateRuleApiCost('rule42', {})!.requests).toBe(1 + 1); // releases + changelog files, which few projects need
    expect(estimateRuleApiCost('rule42', { acceptReleaseNotes: false })!.requests).toBe(5);
    expect(estimateRuleApiCost('rule42', { acceptReleaseNotes: false, searchPaths: [''], filenames: ['CHANGELOG.md'] })!.requests).toBe(1);
    expect(estimateRuleApiCost('rule44', {})!.requests).toBe(1);
    expect(estimateRuleApiCost('rule41', {})!.requests).toBe(0);
    expect(estimateRuleApiCost('rule41', { acceptLicenseFiles: false })!.requests).toBe(0);
    expect(estimateRuleApiCost('rule47', {})!.requests).toBe(4);
    expect(estimateRuleApiCost('rule47', { docsPaths: ['docs'], acceptWebsite: false, guidanceReadmeMinLength: 0 })!.requests).toBe(1);
  });

  it('counts each request that rules share once', () => {
    const total = (...ids: string[]): number => estimateApiCost(Object.fromEntries(ids.map((id) => [id, { enabled: true, config: {} }])), 'github')!.total;
    expect(total('rule1', 'rule2')).toBe(2); // repository info + branches
    expect(total('rule12', 'rule31')).toBe(2); // repository info + releases
    expect(total('rule13', 'rule24')).toBe(2); // repository info + community profile
    // Typically 3 and 2 search paths, but one community profile for rule13, 34 and 35.
    expect(total('rule13', 'rule34', 'rule35')).toBe(1 + 1 + 3 + 2);
    expect(total('rule25', 'rule34')).toBe(1 + 4 + 3 + 1);
    expect(total('rule4', 'rule44')).toBe(2); // repository info + contributors
    expect(total('rule19', 'rule47')).toBe(1 + 1 + 3); // one Pages request for both
    expect(total('rule40', 'rule47')).toBe(1 + 1 + 3); // one README for both
    expect(total('rule12', 'rule42')).toBe(1 + 1 + 1); // one release list for both
    expect(total('rule32', 'rule49')).toBe(1 + 3); // one merged PR author list for both
    expect(estimateRuleApiCost('rule36', {})).toEqual({ requests: 1, searchRequests: 0, graphql: false });
  });

  it('shares the community profile only with rules that read it', () => {
    const rules = { rule24: { enabled: true, config: {} }, rule34: { enabled: true, config: { includeOrgDefaults: false } } };
    expect(estimateApiCost(rules, 'github')!.total).toBe(1 + 1 + 3);
    const noAlerts = { rule27: { enabled: true, config: {} }, rule28: { enabled: true, config: { sources: ['osv'] } } };
    expect(estimateApiCost(noAlerts, 'github')!.total).toBe(2);
  });

  it('matches the reference config.json: close to the measured average of 56 requests per project', () => {
    const result = estimateApiCost(config.rules, 'github')!;
    // Counted over 72 projects: 4,042 requests, 186 of them further pages of long lists, which are not estimated.
    expect(Math.abs(result.total - (4042 - 186) / 72)).toBeLessThan(3);
    expect(result.usesGraphQl).toBe(true);
    expect(result.searchRequests).toBeGreaterThan(0);
    expect(Object.keys(result.perRule).length).toBe(Object.values(config.rules).filter((r) => r.enabled).length);
  });
});
