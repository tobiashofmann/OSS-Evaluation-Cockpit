// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { runRules } from '../src/core/engine';
import { NotDeterminableError } from '../src/core/errors';
import { RuleRegistry } from '../src/core/registry';
import type { Config, Rule, RuleContext } from '../src/core/types';

const ctx = (over: Partial<RuleContext['repo']> = {}): RuleContext => ({
  repo: { platform: 'github', owner: 'o', repo: 'r', ...over },
  provider: { platform: 'github' },
});
const cfg = (over = {}) => ({ enabled: true, prio: 1 as const, title: 'T', description: 'D', config: {}, ...over });
const rule = (id: string, run: Rule['run'], extra: Partial<Rule> = {}): Rule => ({ id, platforms: ['github', 'gitlab'], run, ...extra });
const registryOf = (...rules: Rule[]) => {
  const r = new RuleRegistry();
  rules.forEach((x) => r.register(x));
  return r;
};

describe('runRules', () => {
  it('returns title, description and prio from config', async () => {
    const config: Config = { rules: { rule1: cfg({ prio: 2, title: 'Branches' }) } };
    const res = await runRules(ctx(), config, registryOf(rule('rule1', async () => true)));
    expect(res).toEqual([{ id: 'rule1', title: 'Branches', description: 'D', prio: 2, result: true }]);
  });

  it('skips disabled rules, platform mismatches, disabledRules and missing config', async () => {
    const warnings: string[] = [];
    const config: Config = {
      rules: {
        rule1: cfg({ enabled: false }),
        rule2: cfg({ platforms: ['gitlab'] }),
        rule3: cfg(),
        rule4: cfg(),
      },
    };
    const reg = registryOf(
      rule('rule1', async () => true),
      rule('rule2', async () => true),
      rule('rule3', async () => true),
      rule('rule4', async () => true, { platforms: ['gitlab'] }),
      rule('rule5', async () => true),
    );
    const res = await runRules(ctx({ disabledRules: ['rule3'] }), config, reg, (m) => warnings.push(m));
    expect(res).toEqual([]);
    expect(warnings).toEqual(['No config entry for rule5, skipped']);
  });

  it('skips a rule whose precondition fails', async () => {
    const config: Config = { rules: { rule22: cfg({ prio: 0 }) } };
    const reg = registryOf(rule('rule22', async () => true, { precondition: async () => false }));
    expect(await runRules(ctx(), config, reg)).toEqual([]);
  });

  it('keeps the reason a rule gives for its result and reports it (ADR-003)', async () => {
    const config: Config = { rules: { rule1: cfg(), rule2: cfg() } };
    const reason = { text: '3 of 10 stars' };
    const reg = registryOf(rule('rule1', async () => ({ result: false, reason })), rule('rule2', async () => ({ result: true })));
    const notes: (string | undefined)[] = [];
    const results = await runRules(ctx(), config, reg, undefined, undefined, { onState: (e) => { if (e.state === 'failed') notes.push(e.note); } });
    expect(results[0]).toMatchObject({ result: false, reason });
    expect(results[1]).toMatchObject({ result: true });
    expect(results[1]).not.toHaveProperty('reason');
    expect(notes).toEqual(['3 of 10 stars']);
  });

  it('reports not-determinable errors and keeps running other rules', async () => {
    const config: Config = { rules: { rule1: cfg(), rule2: cfg() } };
    const reg = registryOf(
      rule('rule1', async () => {
        throw new NotDeterminableError('HTTP 403');
      }),
      rule('rule2', async () => {
        throw new Error('boom');
      }),
      rule('rule3', async () => true),
    );
    const res = await runRules(ctx(), { rules: { ...config.rules, rule3: cfg() } }, reg);
    expect(res.map((r) => [r.id, r.result, r.error])).toEqual([
      ['rule1', false, 'HTTP 403'],
      ['rule2', false, 'Unexpected error: boom'],
      ['rule3', true, undefined],
    ]);
  });

  it('handles non-Error throws', async () => {
    const config: Config = { rules: { rule1: cfg() } };
    const reg = registryOf(rule('rule1', () => Promise.reject('x')));
    expect((await runRules(ctx(), config, reg))[0]?.error).toBe('Unexpected error: x');
  });

  it('reports progress before each applicable rule (done of total), skipping disabled ones', async () => {
    const config: Config = { rules: { rule1: cfg({ title: 'One' }), rule2: cfg({ enabled: false }), rule3: cfg({ title: 'Three' }) } };
    const reg = registryOf(rule('rule1', async () => true), rule('rule2', async () => true), rule('rule3', async () => true));
    const seen: unknown[] = [];
    await runRules(ctx(), config, reg, undefined, (info) => seen.push(info));
    expect(seen).toEqual([{ id: 'rule1', title: 'One', done: 0, total: 2 }, { id: 'rule3', title: 'Three', done: 1, total: 2 }]);
  });

  it('runs rules in parallel up to the limit and keeps the result order', async () => {
    const config: Config = { rules: { rule1: cfg(), rule2: cfg(), rule3: cfg(), rule4: cfg(), rule5: cfg() } };
    let active = 0;
    let max = 0;
    const slow = (id: string, ms: number) =>
      rule(id, async () => {
        max = Math.max(max, ++active);
        await new Promise((resolve) => setTimeout(resolve, ms));
        active--;
        return true;
      });
    const reg = registryOf(slow('rule1', 30), slow('rule2', 5), slow('rule3', 5), slow('rule4', 5), slow('rule5', 5));
    const results = await runRules(ctx(), config, reg, undefined, undefined, { concurrency: 3 });
    expect(max).toBe(3);
    expect(results.map((r) => r.id)).toEqual(['rule1', 'rule2', 'rule3', 'rule4', 'rule5']);
  });

  it('runs one rule at a time by default and for an invalid limit', async () => {
    const config: Config = { rules: { rule1: cfg(), rule2: cfg() } };
    for (const concurrency of [undefined, 0, Number.NaN]) {
      const seen: string[] = [];
      const reg = registryOf(rule('rule1', async () => true), rule('rule2', async () => true));
      await runRules(ctx(), config, reg, undefined, undefined, { concurrency, onState: (e) => seen.push(`${e.id} ${e.state}`) });
      expect(seen).toEqual(['rule1 waiting', 'rule2 waiting', 'rule1 running', 'rule1 passed', 'rule2 running', 'rule2 passed']);
    }
  });

  it('reports failed, failed to run and skipped rules with the reason', async () => {
    const config: Config = { rules: { rule1: cfg(), rule2: cfg(), rule3: cfg({ enabled: false }), rule4: cfg({ platforms: ['gitlab'] }), rule5: cfg() } };
    const never = { ...rule('rule5', async () => true), precondition: async () => false };
    const reg = registryOf(rule('rule1', async () => false), rule('rule2', async () => { throw new Error('boom'); }), rule('rule3', async () => true), rule('rule4', async () => true), never);
    const seen: string[] = [];
    const results = await runRules(ctx(), config, reg, undefined, undefined, { onState: (e) => { if (e.state !== 'waiting' && e.state !== 'running') seen.push(`${e.id} ${e.state} ${e.note ?? ''}`.trim()); } });
    expect(seen).toEqual(['rule3 skipped disabled in the config', 'rule4 skipped not for github', 'rule1 failed', 'rule2 error Unexpected error: boom', 'rule5 skipped precondition not met']);
    expect(results.map((r) => r.id)).toEqual(['rule1', 'rule2']);
  });

  it('runs only the rules of the project type and keeps their priority', async () => {
    const config: Config = { rules: { rule1: cfg(), rule2: cfg({ projectTypes: ['component'] }), rule3: cfg({ projectTypes: ['guidance'], prio: 2 }), rule4: cfg({ projectTypes: ['component', 'guidance'] }) } };
    const reg = registryOf(...['rule1', 'rule2', 'rule3', 'rule4'].map((id) => rule(id, async () => true)));
    const skipped: string[] = [];
    const results = await runRules(ctx({ projectType: 'guidance' }), config, reg, undefined, undefined, { onState: (e) => { if (e.state === 'skipped') skipped.push(`${e.id} ${e.note}`); } });
    expect(results.map((r) => [r.id, r.prio])).toEqual([['rule1', 1], ['rule3', 2], ['rule4', 1]]);
    expect(skipped).toEqual(['rule2 not for guidance projects']);
    expect((await runRules(ctx({ projectType: 'component' }), config, reg)).map((r) => r.id)).toEqual(['rule1', 'rule2', 'rule4']);
    // A repository without a known type gets every rule.
    expect(await runRules(ctx(), config, reg)).toHaveLength(4);
  });
});
