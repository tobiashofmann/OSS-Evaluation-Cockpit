// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { RuleResult } from './types';

/** Overall evaluation status of a project (traffic light). */
export type Status = 'green' | 'blue' | 'yellow' | 'red' | 'none';

/**
 * Sort order of statuses from best to worst, `none` (not evaluated) last.
 */
export const STATUS_ORDER: readonly Status[] = ['green', 'blue', 'yellow', 'red', 'none'];

/** Options of {@link computeStatus}. */
export interface StatusOptions {
  /** Number of information (prio 3) rules that may fail while the status stays green. Default 0. */
  infoTolerance?: number;
  /** Number of optional (prio 2) rules that may fail while the status stays green or blue (ADR-008). Default 0. */
  optionalTolerance?: number;
}

/**
 * Score in percent: how much of what the status green needs is met. Per type (prio 1, 2, 3) as many checks are needed as
 * were evaluated, minus the tolerance; failures within the tolerance cost nothing. Rounded down, so 100 means green and
 * nothing else does. Prio 0 rules are ignored.
 * @param results rule results of one repository
 * @param options scoring tolerance
 * @returns 0-100, or `undefined` if there is no result with a traffic light
 */
export function computeScore(results: readonly Pick<RuleResult, 'prio' | 'result'>[], options: StatusOptions = {}): number | undefined {
  const tolerance = { 1: 0, 2: options.optionalTolerance ?? 0, 3: options.infoTolerance ?? 0 };
  let needed = 0;
  let met = 0;
  for (const prio of [1, 2, 3] as const) {
    const rated = results.filter((r) => r.prio === prio);
    const need = Math.max(0, rated.length - tolerance[prio]);
    needed += need;
    met += Math.min(need, rated.filter((r) => r.result).length);
  }
  if (!results.some((r) => r.prio !== 0)) return undefined;
  return needed === 0 ? 100 : Math.floor((met / needed) * 100);
}

/**
 * Derives the overall status from rule results.
 *
 * A failed prio 1 rule gives red. More than `optionalTolerance` failed prio 2 rules give yellow. More than
 * `infoTolerance` failed prio 3 rules give blue; otherwise green. Prio 0 rules have no traffic light and are ignored. Results that could not be determined
 * count as failed.
 * @param results rule results of one repository
 * @param options scoring tolerance
 * @returns `none` if there is no result with a traffic light, else the worst status
 */
export function computeStatus(results: readonly RuleResult[], options: StatusOptions = {}): Status {
  const rated = results.filter((r) => r.prio !== 0);
  if (rated.length === 0) return 'none';
  const failures = (p: number): number => rated.filter((r) => r.prio === p && !r.result).length;
  if (failures(1) > 0) return 'red';
  if (failures(2) > (options.optionalTolerance ?? 0)) return 'yellow';
  if (failures(3) > (options.infoTolerance ?? 0)) return 'blue';
  return 'green';
}
