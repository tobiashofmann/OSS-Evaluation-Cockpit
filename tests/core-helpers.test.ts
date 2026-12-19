// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { HttpError, NotDeterminableError, falseOn404, requireNumber } from '../src/core/errors';
import { loadPluginRules, assertRule } from '../src/core/plugins';
import { RuleRegistry } from '../src/core/registry';
import { computeStatus } from '../src/core/status';
import type { RuleResult } from '../src/core/types';

const res = (prio: RuleResult['prio'], result: boolean): RuleResult => ({ id: 'r', title: '', description: '', prio, result });

describe('computeStatus', () => {
  it('is none without rated results (prio 0 ignored)', () => {
    expect(computeStatus([])).toBe('none');
    expect(computeStatus([res(0, false)])).toBe('none');
  });
  it('maps the worst failed prio to a color', () => {
    expect(computeStatus([res(1, true), res(2, true), res(3, true)])).toBe('green');
    expect(computeStatus([res(3, false)])).toBe('blue');
    expect(computeStatus([res(3, false), res(2, false)])).toBe('yellow');
    expect(computeStatus([res(2, false), res(1, false)])).toBe('red');
  });
});

describe('falseOn404 / requireNumber', () => {
  it('returns false on 404, rethrows others as not determinable', async () => {
    expect(await falseOn404(() => Promise.reject(new HttpError(404)))).toBe(false);
    await expect(falseOn404(() => Promise.reject(new HttpError(403)))).rejects.toBeInstanceOf(NotDeterminableError);
    await expect(falseOn404(() => Promise.reject(new TypeError('x')))).rejects.toBeInstanceOf(TypeError);
    expect(await falseOn404(async () => true)).toBe(true);
  });
  it('requires numbers', () => {
    expect(requireNumber(3, 'f')).toBe(3);
    expect(() => requireNumber(undefined, 'f')).toThrow(NotDeterminableError);
    expect(() => requireNumber(NaN, 'f')).toThrow(/not a number/);
  });
});

describe('RuleRegistry and plugins', () => {
  const ok = { id: 'my-rule', platforms: ['github'], run: async () => true };
  it('rejects duplicate ids', () => {
    const r = new RuleRegistry();
    r.register(ok as never);
    expect(() => r.register(ok as never)).toThrow(/already registered/);
    expect(r.get('my-rule')).toBeDefined();
  });
  it('loads default, rule and rules exports', async () => {
    const r = new RuleRegistry();
    await loadPluginRules(['a', 'b', 'c'], r, async (p) =>
      p === 'a' ? { default: { ...ok, id: 'a1' } } : p === 'b' ? { rule: { ...ok, id: 'b1' } } : { rules: [{ ...ok, id: 'c1' }, { ...ok, id: 'c2' }] },
    );
    expect(r.list().map((x) => x.id)).toEqual(['a1', 'b1', 'c1', 'c2']);
  });
  it('validates the export shape', () => {
    expect(() => assertRule(null, 'm')).toThrow(/not an object/);
    expect(() => assertRule({ ...ok, id: 5 }, 'm')).toThrow(/"id"/);
    expect(() => assertRule({ ...ok, platforms: [] }, 'm')).toThrow(/platforms/);
    expect(() => assertRule({ ...ok, run: 1 }, 'm')).toThrow(/"run"/);
    expect(() => assertRule({ ...ok, precondition: 1 }, 'm')).toThrow(/precondition/);
    expect(assertRule({ ...ok, precondition: async () => true }, 'm').id).toBe('my-rule');
  });
});
