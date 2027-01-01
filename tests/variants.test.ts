// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateAdHoc } from '../src/cli/evaluate';
import { loadVariants } from '../src/cli/variants';
import { parseRepoUrl } from '../src/core/repoUrl';
import { computeScore, computeStatus } from '../src/core/status';
import { builtinVariantInfo, countByType, diffVariant, mergeVariant, ruleSettings, slugifyVariantName } from '../src/core/variants';
import { webUrl } from '../src/core/hosts';
import { ConfigError, validateVariantData } from '../src/core/validate';
import { referenceConfig } from './helpers';
import type { RuleResult } from '../src/core/types';

const res = (prio: RuleResult['prio'], result: boolean): RuleResult => ({ id: 'r', title: '', description: '', prio, result });

describe('computeStatus with tolerance', () => {
  it('allows information failures up to the tolerance', () => {
    const results = [res(1, true), res(3, false), res(3, false)];
    expect(computeStatus(results)).toBe('blue');
    expect(computeStatus(results, { infoTolerance: 1 })).toBe('blue');
    expect(computeStatus(results, { infoTolerance: 2 })).toBe('green');
    expect(computeStatus([res(2, false), res(3, false)], { infoTolerance: 5 })).toBe('yellow');
    expect(computeStatus([res(1, false)], { infoTolerance: 5 })).toBe('red');
  });
  it('allows optional failures up to the optional tolerance (ADR-008)', () => {
    const results = [res(1, true), res(2, false), res(2, false), res(3, false)];
    expect(computeStatus(results, { optionalTolerance: 1, infoTolerance: 1 })).toBe('yellow');
    expect(computeStatus(results, { optionalTolerance: 2, infoTolerance: 1 })).toBe('green');
    expect(computeStatus(results, { optionalTolerance: 2 })).toBe('blue');
    expect(computeStatus([...results, res(1, false)], { optionalTolerance: 20, infoTolerance: 20 })).toBe('red');
  });
});

describe('computeScore', () => {
  const many = (prio: RuleResult['prio'], passed: number, failed: number): RuleResult[] => [...Array.from({ length: passed }, () => res(prio, true)), ...Array.from({ length: failed }, () => res(prio, false))];
  const tolerance = { optionalTolerance: 2, infoTolerance: 3 };
  it('is 100 if all needed checks pass, also with failures within the tolerance and of rules that are not scored', () => {
    expect(computeScore([...many(1, 8, 0), ...many(2, 17, 2), ...many(3, 10, 3), ...many(0, 0, 4)], tolerance)).toBe(100);
    expect(computeScore(many(3, 0, 2), tolerance)).toBe(100);
  });
  it('is the met share of the needed checks, rounded down', () => {
    // needed: 8 + 17 + 10 = 35
    expect(computeScore([...many(1, 7, 1), ...many(2, 19, 0), ...many(3, 13, 0)], tolerance)).toBe(97);
    expect(computeScore([...many(1, 8, 0), ...many(2, 15, 4), ...many(3, 13, 0)], tolerance)).toBe(94);
    expect(computeScore([...many(1, 1, 0), ...many(2, 1, 1)])).toBe(66);
    expect(computeScore([...many(1, 300, 1)])).toBe(99);
    expect(computeScore(many(1, 0, 3))).toBe(0);
  });
  it('is undefined without a rated result', () => {
    expect(computeScore([])).toBeUndefined();
    expect(computeScore(many(0, 2, 1))).toBeUndefined();
  });
  it('is 100 exactly for green', () => {
    for (let m = 0; m < 2; m++) for (let o = 0; o < 5; o++) for (let i = 0; i < 6; i++) {
      const results = [...many(1, 3, m), ...many(2, 4, o), ...many(3, 4, i)];
      expect(computeScore(results, tolerance) === 100, `${m}/${o}/${i}`).toBe(computeStatus(results, tolerance) === 'green');
    }
  });
});

describe('mergeVariant / countByType / diffVariant', () => {
  it('overrides enabled flag and thresholds, leaves the base untouched', () => {
    const merged = mergeVariant(referenceConfig, { rules: { rule8: { enabled: false }, rule15: { config: { min_days_old: 365 } } } });
    expect(merged.rules.rule8!.enabled).toBe(false);
    expect(merged.rules.rule15!.config.min_days_old).toBe(365);
    expect(merged.rules.rule15!.prio).toBe(referenceConfig.rules.rule15!.prio);
    expect(referenceConfig.rules.rule8!.enabled).toBe(true);
    expect(referenceConfig.rules.rule15!.config.min_days_old).toBe(180);
  });
  it('counts enabled rules per type', () => {
    const base = countByType(referenceConfig);
    expect(base.mandatory + base.optional + base.informative).toBeLessThanOrEqual(Object.keys(referenceConfig.rules).length);
    const fewer = countByType(mergeVariant(referenceConfig, { rules: { rule2: { enabled: false } } }));
    expect(fewer.optional).toBe(base.optional - 1);
  });
  it('stores only the differences', () => {
    const effective = Object.fromEntries(Object.entries(referenceConfig.rules).map(([id, r]) => [id, { enabled: r.enabled, config: { ...r.config } }]));
    expect(diffVariant(referenceConfig, effective)).toEqual({});
    effective.rule8 = { enabled: false, config: { min: 20 } };
    effective.rule7 = { enabled: true, config: { min: 99 } };
    expect(diffVariant(referenceConfig, effective)).toEqual({ rule8: { enabled: false }, rule7: { config: { min: 99 } } });
    expect(diffVariant(referenceConfig, {})).toEqual({});
  });
});

describe('slugifyVariantName', () => {
  it('creates valid ids', () => {
    expect(slugifyVariantName('Productive Use (Strict)')).toBe('productive-use-strict');
    expect(slugifyVariantName('Grösse & Qualität')).toBe('grosse-qualitat');
    expect(slugifyVariantName('###')).toBeUndefined();
  });
});

describe('validateVariantData', () => {
  it('fills defaults and accepts a valid variant', () => {
    const v = validateVariantData('strict', { name: 'Strict' }, referenceConfig);
    expect(v).toEqual({ name: 'Strict', description: undefined, infoTolerance: 0, optionalTolerance: 0, rules: {}, projects: [] });
  });
  it('rejects bad ids, unknown rules, unknown keys and bad project ids', () => {
    expect(() => validateVariantData('Bad Id', { name: 'x' }, referenceConfig)).toThrow(/variant id/);
    expect(() => validateVariantData('v', { name: 'x', rules: { nope: { enabled: false } } }, referenceConfig)).toThrow(/unknown rule "nope"/);
    // Names every object inherits are no rule ids.
    for (const id of ['constructor', 'toString', '__proto__']) {
      expect(() => validateVariantData('v', JSON.parse(`{"name":"x","rules":{"${id}":{"enabled":false}}}`), referenceConfig), id).toThrow(`unknown rule "${id}"`);
    }
    expect(() => validateVariantData('v', { name: 'x', extra: 1 }, referenceConfig)).toThrow(ConfigError);
    expect(() => validateVariantData('v', { name: 'x', projects: ['not an id'] }, referenceConfig)).toThrow(ConfigError);
    expect(() => validateVariantData('v', { name: 'x', infoTolerance: 21 }, referenceConfig)).toThrow(ConfigError);
  });
});

describe('parseRepoUrl', () => {
  it('parses GitHub and GitLab URLs', () => {
    expect(parseRepoUrl('https://github.com/eclipse-ee4j/jersey')).toEqual({ platform: 'github', baseUrl: 'https://github.com', host: 'github.com', owner: 'eclipse-ee4j', repo: 'jersey' });
    expect(parseRepoUrl('github.com/o/r.git/')).toMatchObject({ owner: 'o', repo: 'r' });
    expect(parseRepoUrl('https://github.com/o/r/tree/main/docs')).toMatchObject({ owner: 'o', repo: 'r' });
    expect(parseRepoUrl('https://gitlab.com/group/sub/project/-/issues')).toMatchObject({ platform: 'gitlab', owner: 'group/sub', repo: 'project' });
    expect(parseRepoUrl('https://www.gitlab.com/inkscape/inkscape')).toMatchObject({ host: 'gitlab.com' });
    expect(parseRepoUrl('https://github.example.com/o/r')).toMatchObject({ platform: 'github', baseUrl: 'https://github.example.com' });
    expect(parseRepoUrl('http://gitlab.corp.example/g/p')).toMatchObject({ platform: 'gitlab', baseUrl: 'http://gitlab.corp.example' });
  });
  it('reports why a URL is rejected', () => {
    expect(parseRepoUrl('')).toEqual({ error: 'invalid' });
    expect(parseRepoUrl('ftp://github.com/o/r')).toEqual({ error: 'invalid' });
    expect(parseRepoUrl('https://bitbucket.org/o/r')).toEqual({ error: 'unsupported' });
    expect(parseRepoUrl('https://github.com/o')).toEqual({ error: 'incomplete' });
    expect(parseRepoUrl('https://github.com/o/bad name')).toEqual({ error: 'invalid' });
    expect(parseRepoUrl('http://')).toEqual({ error: 'invalid' });
  });
});

describe('variant thresholds', () => {
  const variant = (rules: unknown) => validateVariantData('v', { name: 'V', rules }, referenceConfig);

  it('must have the type and range of the config schema, named by variant and rule', () => {
    expect(() => variant({ rule1: { config: { min: 'many' } } })).toThrow('variant v/rules/rule1/config/min: must be integer');
    expect(() => variant({ rule21: { config: { minPassedPercentage: 'high' } } })).toThrow(/rule21\/config\/minPassedPercentage/);
    expect(() => variant({ rule21: { config: { minPassedPercentage: 101 } } })).toThrow(ConfigError);
    expect(() => variant({ rule1: { config: { typo: 1 } } })).toThrow(ConfigError);
    expect(variant({ rule1: { config: { min: 3 } }, rule2: { enabled: false } }).rules.rule1).toEqual({ config: { min: 3 } });
  });
  it('are checked for an ad hoc run in the same way', () => {
    expect(() => validateAdHoc({ infoTolerance: 0, rules: { rule1: { config: { min: 'x' } } } }, referenceConfig)).toThrow('variant adhoc/rules/rule1/config/min');
    expect(() => validateAdHoc({ infoTolerance: 99, rules: {} }, referenceConfig)).toThrow(ConfigError);
    expect(() => validateAdHoc({ infoTolerance: 2, rules: { rule1: { enabled: false } } }, referenceConfig)).not.toThrow();
  });
  it('are valid in a complete variant file', async () => {
    const variants = await loadVariants('tests/fixtures/variants', referenceConfig);
    expect([...variants.keys()]).toEqual(['example']);
    expect(variants.get('example')).toMatchObject({ optionalTolerance: 1, infoTolerance: 4, rules: { rule21: { config: { minPassedPercentage: 80 } } } });
  });
  it('must not have a reserved file name', async () => {
    for (const file of ['all.json', 'adhoc.yaml', 'new.yml', 'default.json']) {
      const dir = await mkdtemp(join(tmpdir(), 'cockpit-variants-'));
      await writeFile(join(dir, file), '{"name": "X"}');
      await expect(loadVariants(dir, referenceConfig), file).rejects.toThrow(/is reserved; rename the file/);
    }
  });
  it('are valid in every committed variant file; having none is fine', async () => {
    await expect(loadVariants('config/variants', referenceConfig)).resolves.toBeInstanceOf(Map);
    expect(await loadVariants('tests/fixtures/no-such-folder', referenceConfig)).toEqual(new Map());
  });
});

describe('built-in variant and instance URLs', () => {
  it('describes the built-in variant with the settings of the configuration', () => {
    const info = builtinVariantInfo(referenceConfig);
    expect(info).toMatchObject({ id: 'default', name: 'All Checks (Defaults)', builtin: true, infoTolerance: 3, optionalTolerance: 2, projects: [], counts: countByType(referenceConfig) });
    expect(info.rules).toEqual(ruleSettings(referenceConfig));
    expect(builtinVariantInfo({ rules: referenceConfig.rules })).toMatchObject({ infoTolerance: 0, optionalTolerance: 0 });
    expect(info.rules.rule1).toEqual({ enabled: true, config: referenceConfig.rules.rule1!.config });
  });
  it('takes the public instance unless a base URL is given, without a trailing slash', () => {
    expect(webUrl('github')).toBe('https://github.com');
    expect(webUrl('gitlab')).toBe('https://gitlab.com');
    expect(webUrl('gitlab', 'https://git.example/')).toBe('https://git.example');
  });
});
