// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ConfigError,
  parseConfigText,
  requireTokens,
  validateConfigData,
  validateReposData,
} from '../src/core/validate';

const load = (f: string): unknown => parseConfigText(readFileSync(`config/${f}`, 'utf8'), f);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe('reference config', () => {
  it('config.schema.json is the schema printed in section 3 of RULES.md', () => {
    const section = readFileSync('RULES.md', 'utf8').split('\n## 3. ')[1]!.split('\n## ')[0]!;
    const blocks = [...section.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]!) as { $schema?: string });
    expect(blocks.find((b) => b.$schema)).toEqual(load('config.schema.json'));
  });
  it('RULES.md section 2.1 lists the complexity of every rule as in config.json', () => {
    const section = readFileSync('RULES.md', 'utf8').split('\n### 2.1 ')[1]!.split('\n## 3. ')[0]!;
    const rows = [...section.matchAll(/^\| (rule\d+) \| (.+) \| `(\w+)` \|$/gm)].map((m) => m.slice(1));
    const { rules } = JSON.parse(readFileSync('config/config.json', 'utf8')) as { rules: Record<string, { title: string; complexity: string }> };
    expect(rows).toEqual(Object.entries(rules).map(([id, r]) => [id, r.title, r.complexity]));
  });
  it('config.json is valid and defines all rules required by the schema', () => {
    const cfg = validateConfigData(load('config.json'));
    expect(Object.keys(cfg.rules).sort()).toEqual([...(load('config.schema.json') as { properties: { rules: { required: string[] } } }).properties.rules.required].sort());
  });
  it('repos.json is valid', () => {
    const cfg = validateConfigData(load('config.json'));
    expect(validateReposData(load('repos.json'), cfg).repos.length).toBeGreaterThan(0);
  });
});

describe('validateConfigData', () => {
  it('rejects a missing rule and unknown keys with all problems listed', () => {
    const bad = clone(load('config.json')) as { rules: Record<string, { config: Record<string, unknown> }> };
    delete bad.rules.rule1;
    bad.rules.rule2!.config.typo = 1;
    expect(() => validateConfigData(bad)).toThrow(ConfigError);
    try {
      validateConfigData(bad);
    } catch (e) {
      expect((e as ConfigError).problems.length).toBeGreaterThanOrEqual(2);
    }
  });
  it('accepts plugin rules and pluginRules', () => {
    const cfg = clone(load('config.json')) as { rules: Record<string, unknown>; pluginRules?: string[] };
    cfg.rules['my-rule'] = { enabled: true, prio: 2, title: 'Mine', description: 'd', config: { x: 1 } };
    cfg.pluginRules = ['./plugins/my-rule.js'];
    expect(validateConfigData(cfg).pluginRules).toEqual(['./plugins/my-rule.js']);
  });
});

describe('validateReposData', () => {
  const cfg = validateConfigData(load('config.json'));
  it('rejects unknown rule ids in disabledRules', () => {
    const repos = { repos: [{ name: 'x', type: 'component', owner: 'o', repo: 'r', disabledRules: ['nope'] }] };
    expect(() => validateReposData(repos, cfg)).toThrow(/unknown rule "nope"/);
  });
  it('rejects inherited object names as rule ids', () => {
    for (const id of ['constructor', 'toString', '__proto__']) {
      const repos = { repos: [{ name: 'x', type: 'component', owner: 'o', repo: 'r', disabledRules: [id] }] };
      // `__proto__` already fails the id pattern of the schema; the other two pass it and need the own-key check.
      expect(() => validateReposData(repos, cfg), id).toThrow(ConfigError);
    }
  });
  it('rejects schema violations (GitHub owner with slash)', () => {
    expect(() => validateReposData({ repos: [{ name: 'x', type: 'component', owner: 'a/b', repo: 'r' }] }, cfg)).toThrow(ConfigError);
  });
  it('requires a known project type for every repository', () => {
    expect(() => validateReposData({ repos: [{ name: 'x', owner: 'o', repo: 'r' }] }, cfg)).toThrow(/type/);
    expect(() => validateReposData({ repos: [{ name: 'x', type: 'other', owner: 'o', repo: 'r' }] }, cfg)).toThrow(ConfigError);
    expect(validateReposData({ repos: [{ name: 'x', type: 'guidance', owner: 'o', repo: 'r' }] }, cfg).repos[0]?.type).toBe('guidance');
  });
  it('accepts only a non-empty list of known project types on a rule', () => {
    const raw = load('config.json') as { rules: Record<string, Record<string, unknown>> };
    for (const projectTypes of [[], ['other'], ['guidance', 'guidance'], 'guidance']) {
      raw.rules.rule1!.projectTypes = projectTypes;
      expect(() => validateConfigData(raw), JSON.stringify(projectTypes)).toThrow(ConfigError);
    }
    raw.rules.rule1!.projectTypes = ['guidance'];
    expect(validateConfigData(raw).rules.rule1?.projectTypes).toEqual(['guidance']);
  });
  it('restricts the rules of the reference config that do not fit guidance projects', () => {
    const restricted = Object.entries(cfg.rules).filter(([, r]) => r.projectTypes).map(([id, r]) => [id, r.projectTypes]);
    const types = (n: number): string[] => ([5, 45, 48].includes(n) ? ['component'] : ['component', 'tooling']);
    // rule47 (documentation) applies to every type. rule6 (wiki) skips guidance.
    expect(restricted).toEqual([4, 5, 6, 12, 17, 18, 20, 21, 25, 27, 28, 29, 30, 31, 32, 33, 36, 39, 42, 43, 44, 45, 48].map((n) => [`rule${n}`, types(n)]));
  });
  it('has the rule ids 1 to 49 without a gap', () => {
    expect(Object.keys(cfg.rules)).toEqual(Array.from({ length: 49 }, (_, i) => `rule${i + 1}`));
  });
  it('allows GitLab sub groups', () => {
    const repos = { repos: [{ name: 'x', type: 'component', platform: 'gitlab', owner: 'g/sub', repo: 'r' }] };
    expect(validateReposData(repos, cfg).repos).toHaveLength(1);
  });
});

describe('parseConfigText', () => {
  it('parses JSON and YAML, reports syntax errors', () => {
    expect(parseConfigText('{"a":1}', 'f')).toEqual({ a: 1 });
    expect(parseConfigText('a: 1\nb: [x]', 'f')).toEqual({ a: 1, b: ['x'] });
    expect(() => parseConfigText('a: [', 'f.yaml')).toThrow(/f.yaml/);
  });
});

describe('requireTokens', () => {
  const repos = (p?: 'github' | 'gitlab') => ({ repos: [{ name: 'x', type: 'component' as const, owner: 'o', repo: 'r', platform: p }] });
  it('requires a token per used platform', () => {
    expect(() => requireTokens(repos(), {})).toThrow(/"token"/);
    expect(() => requireTokens(repos('gitlab'), { token: 'a' })).toThrow(/gitlab_token/);
    expect(() => requireTokens(repos('gitlab'), { gitlab_token: 'b' })).not.toThrow();
    expect(() => requireTokens(repos(), { token: 'a' })).not.toThrow();
  });
});
