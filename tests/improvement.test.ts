// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { improvementPlan } from '../src/core/improvement';
import type { FailedRule } from '../src/core/results';
import { computeStatus } from '../src/core/status';
import type { Prio } from '../src/core/types';

const failed = (...prios: Prio[]): FailedRule[] => prios.map((prio, i) => ({ id: `r${i}`, prio }));
const run = (list: FailedRule[], optionalTolerance?: number, infoTolerance?: number): Parameters<typeof improvementPlan>[0] => ({
  status: computeStatus(list.map((f) => ({ ...f, title: '', description: '', result: false })), { optionalTolerance, infoTolerance }),
  failed: list, optionalTolerance, infoTolerance,
});
const shape = (r: Parameters<typeof improvementPlan>[0]): unknown => improvementPlan(r).map((s) => [s.target, s.groups.map((g) => [g.prio, g.needed, g.total])]);

describe('improvementPlan', () => {
  it('lists what is needed for blue, then what green needs in addition', () => {
    expect(shape(run(failed(1, 1, 2, 2, 2, 3, 3), 2, 1))).toEqual([['blue', [[1, 2, 2], [2, 1, 3]]], ['green', [[3, 1, 2]]]]);
    expect(shape(run(failed(2, 3)))).toEqual([['blue', [[2, 1, 1]]], ['green', [[3, 1, 1]]]]);
  });
  it('goes straight to green if the informative failures are tolerated, and skips tolerated optional ones', () => {
    expect(shape(run(failed(1, 2, 2, 3, 3, 3), 2, 3))).toEqual([['green', [[1, 1, 1]]]]);
  });
  it('ignores rules that are not scored', () => {
    expect(shape(run(failed(0, 1)))).toEqual([['green', [[1, 1, 1]]]]);
  });
  it('is empty for green, blue and not evaluated projects', () => {
    expect(improvementPlan(run(failed(3), 0, 1))).toEqual([]);
    expect(improvementPlan(run(failed(3)))).toEqual([]);
    expect(improvementPlan(run([]))).toEqual([]);
  });
  it('groups the tasks by complexity, easiest first and rules without a complexity last', () => {
    const rules = { r0: {}, r1: { complexity: 'high' }, r2: { complexity: 'low' }, r3: { complexity: 'low' } } as const;
    expect(improvementPlan(run(failed(1, 1, 1, 1)), rules)[0]!.groups[0]!.levels.map((l) => [l.complexity, l.rules.map((r) => r.id)])).toEqual([['low', ['r2', 'r3']], ['high', ['r1']], [undefined, ['r0']]]);
  });
});
