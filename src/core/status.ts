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
