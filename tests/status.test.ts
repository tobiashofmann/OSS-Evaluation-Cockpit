// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { STATUS_ORDER, computeStatus, statusBuffer } from '../src/core/status';
import type { Status } from '../src/core/status';
import type { Prio, RuleResult } from '../src/core/types';

describe('STATUS_ORDER', () => {
  it('lists best status first and "none" last', () => {
    expect(STATUS_ORDER[0]).toBe('green');
    expect(STATUS_ORDER[STATUS_ORDER.length - 1]).toBe('none');
  });
});

describe('statusBuffer', () => {
  const tolerance = { optionalTolerance: 2, infoTolerance: 3 };
  const failed = (optional: number, informative: number): RuleResult[] =>
    [...Array<Prio>(optional).fill(2), ...Array<Prio>(informative).fill(3)].map((prio) => ({ id: 'r', title: '', description: '', prio, result: false }));
  const passed: RuleResult = { id: 'p', title: '', description: '', prio: 1, result: true };
  const statusOf = (list: RuleResult[]): Status => computeStatus([passed, ...list], tolerance);
  const buffer = (o: number, i: number): ReturnType<typeof statusBuffer> => statusBuffer({ ...tolerance, status: statusOf(failed(o, i)), failed: failed(o, i) });

  it('gives exactly the failures that computeStatus still tolerates', () => {
    for (let o = 0; o <= 2; o++) {
      for (let i = 0; i <= 5; i++) {
        const status = statusOf(failed(o, i));
        const b = buffer(o, i)!;
        expect(statusOf(failed(o + b.optional, i))).toBe(status);
        expect(statusOf(failed(o + b.optional + 1, i))).toBe('yellow');
        if (status === 'blue') expect(b.informative).toBeUndefined();
        else {
          expect(statusOf(failed(o, i + b.informative!))).toBe('green');
          expect(statusOf(failed(o, i + b.informative! + 1))).toBe('blue');
        }
      }
    }
  });
  it('is tight if one buffer that matters is used up', () => {
    expect(buffer(1, 2)).toEqual({ optional: 1, informative: 1, tight: false });
    expect(buffer(2, 0)).toMatchObject({ optional: 0, tight: true });
    expect(buffer(0, 3)).toMatchObject({ informative: 0, tight: true });
    expect(buffer(1, 5)).toEqual({ optional: 1, tight: false });
    expect(statusBuffer({ status: 'green', failed: [] })).toEqual({ optional: 0, informative: 0, tight: true }); // no tolerance configured
  });
  it('does not exist for other statuses', () => {
    expect(buffer(3, 0)).toBeUndefined();
    expect(statusBuffer({ ...tolerance, status: 'red', failed: failed(0, 0) })).toBeUndefined();
    expect(statusBuffer({ ...tolerance, status: 'none', failed: [] })).toBeUndefined();
  });
});
